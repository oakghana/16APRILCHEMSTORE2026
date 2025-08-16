-- Enhanced Location Hierarchy Functions
-- Improve the location hierarchy logic with proper regional/district relationships

-- Update the get_accessible_locations function with better hierarchy logic
CREATE OR REPLACE FUNCTION get_accessible_locations(user_id INTEGER)
RETURNS TABLE(location_id INTEGER, location_name VARCHAR, location_type VARCHAR, region_name VARCHAR) AS $$
DECLARE
  user_role VARCHAR(100);
  user_region_id INTEGER;
  user_location_id INTEGER;
BEGIN
  -- Get user details
  SELECT r.name, u.region_id, u.location_id
  INTO user_role, user_region_id, user_location_id
  FROM qcc_users u
  JOIN user_roles r ON u.role_id = r.id
  WHERE u.id = user_id;
  
  -- Admin and Central Stores Keeper can access all locations
  IF user_role IN ('Admin', 'Head Office Central Stores Keeper') THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type, COALESCE(reg.name, 'N/A') as region_name
    FROM qcc_locations l
    LEFT JOIN qcc_regions reg ON l.region_id = reg.id
    WHERE l.active = true
    ORDER BY l.type, l.name;
  
  -- Regional Store Keeper can access their region and all districts under it
  ELSIF user_role = 'Regional Store Keeper' THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type, reg.name as region_name
    FROM qcc_locations l
    JOIN qcc_regions reg ON l.region_id = reg.id
    WHERE l.active = true 
    AND (
      l.region_id = user_region_id OR 
      l.parent_location_id IN (
        SELECT id FROM qcc_locations WHERE region_id = user_region_id AND type = 'regional'
      )
    )
    ORDER BY l.type, l.name;
  
  -- District Store Keeper can access their district only
  ELSIF user_role = 'District Store Keeper' THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type, reg.name as region_name
    FROM qcc_locations l
    LEFT JOIN qcc_regions reg ON l.region_id = reg.id
    WHERE l.active = true AND l.id = user_location_id
    ORDER BY l.name;
  
  -- Staff can access their assigned location only
  ELSIF user_role IN ('Head Office Staff', 'Regional Staff', 'District Staff') THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type, reg.name as region_name
    FROM qcc_locations l
    LEFT JOIN qcc_regions reg ON l.region_id = reg.id
    WHERE l.active = true AND l.id = user_location_id
    ORDER BY l.name;
  END IF;
  
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get location hierarchy
CREATE OR REPLACE FUNCTION get_location_hierarchy(location_id INTEGER)
RETURNS TABLE(level INTEGER, location_id INTEGER, location_name VARCHAR, location_type VARCHAR) AS $$
DECLARE
  current_location_id INTEGER := location_id;
  current_level INTEGER := 0;
  location_record RECORD;
BEGIN
  -- Start with the given location
  LOOP
    SELECT id, name, type, parent_location_id
    INTO location_record
    FROM qcc_locations
    WHERE id = current_location_id;
    
    EXIT WHEN NOT FOUND;
    
    RETURN QUERY SELECT current_level, location_record.id, location_record.name, location_record.type;
    
    EXIT WHEN location_record.parent_location_id IS NULL;
    
    current_location_id := location_record.parent_location_id;
    current_level := current_level + 1;
  END LOOP;
  
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get subordinate locations
CREATE OR REPLACE FUNCTION get_subordinate_locations(user_id INTEGER)
RETURNS TABLE(location_id INTEGER, location_name VARCHAR, location_type VARCHAR) AS $$
DECLARE
  user_role VARCHAR(100);
  user_region_id INTEGER;
  user_location_id INTEGER;
BEGIN
  -- Get user details
  SELECT r.name, u.region_id, u.location_id
  INTO user_role, user_region_id, user_location_id
  FROM qcc_users u
  JOIN user_roles r ON u.role_id = r.id
  WHERE u.id = user_id;
  
  -- Regional Store Keeper can see all districts under their region
  IF user_role = 'Regional Store Keeper' THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true 
    AND l.type = 'district'
    AND (l.region_id = user_region_id OR l.parent_location_id = user_location_id);
  
  -- District Store Keeper has no subordinate locations
  ELSIF user_role = 'District Store Keeper' THEN
    RETURN;
  
  -- Admin and Central Stores Keeper can see all locations
  ELSIF user_role IN ('Admin', 'Head Office Central Stores Keeper') THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true;
  END IF;
  
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_qcc_locations_region_parent ON qcc_locations(region_id, parent_location_id);
CREATE INDEX IF NOT EXISTS idx_qcc_locations_type_active ON qcc_locations(type, active);
CREATE INDEX IF NOT EXISTS idx_chemical_stock_location_chemical ON chemical_stock(location_id, chemical_id);
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_location_date ON chemical_receipts(location_id, receipt_date);
CREATE INDEX IF NOT EXISTS idx_chemical_issuances_location_date ON chemical_issuances(from_location_id, to_location_id, issuance_date);
