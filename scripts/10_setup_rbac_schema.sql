-- QCC Chemical Inventory RBAC Setup
-- Role-Based Access Control with Location Hierarchy

-- First, let's populate the user_roles table with the 7 specific roles
INSERT INTO user_roles (name, description, permissions, active) VALUES
(
  'Admin',
  'Full system administrator with complete access',
  '{
    "chemicals": {"create": true, "read": true, "update": true, "delete": true},
    "users": {"create": true, "read": true, "update": true, "delete": true},
    "roles": {"create": true, "read": true, "update": true, "delete": true},
    "suppliers": {"create": true, "read": true, "update": true, "delete": true},
    "unit_types": {"create": true, "read": true, "update": true, "delete": true},
    "locations": {"create": true, "read": true, "update": true, "delete": true},
    "audit_trail": {"read": true},
    "expiry_dashboard": {"read": true},
    "stock_dashboard": {"read": true},
    "chemical_stock": {"read": true},
    "issuances": {"read": true},
    "receipts": {"read": true},
    "scope": "global"
  }'::jsonb,
  true
),
(
  'Head Office Central Stores Keeper',
  'Central stores keeper with full module access',
  '{
    "chemicals": {"create": true, "read": true, "update": "own", "delete": "own"},
    "chemical_stock": {"create": true, "read": true, "update": "own", "delete": "own"},
    "issuances": {"create": true, "read": true, "update": "own", "delete": "own"},
    "receipts": {"create": true, "read": true, "update": "own", "delete": "own"},
    "suppliers": {"read": true},
    "locations": {"read": true},
    "users": {"read": true},
    "expiry_dashboard": {"read": true},
    "stock_dashboard": {"read": true},
    "audit_trail": {"read": true},
    "scope": "global"
  }'::jsonb,
  true
),
(
  'Regional Store Keeper',
  'Regional store keeper with regional and district access',
  '{
    "chemicals": {"create": true, "read": "regional", "update": "own", "delete": "own"},
    "chemical_stock": {"create": true, "read": "regional", "update": "own", "delete": "own"},
    "issuances": {"create": true, "read": "regional", "update": "own", "delete": "own"},
    "receipts": {"create": true, "read": "regional", "update": "own", "delete": "own"},
    "suppliers": {"read": true},
    "locations": {"read": "regional"},
    "users": {"read": "regional"},
    "expiry_dashboard": {"read": "regional"},
    "stock_dashboard": {"read": "regional"},
    "scope": "regional"
  }'::jsonb,
  true
),
(
  'District Store Keeper',
  'District store keeper with district-level access',
  '{
    "chemicals": {"create": true, "read": "district", "update": "own", "delete": "own"},
    "chemical_stock": {"create": true, "read": "district", "update": "own", "delete": "own"},
    "issuances": {"create": true, "read": "district", "update": "own", "delete": "own"},
    "receipts": {"create": true, "read": "district", "update": "own", "delete": "own"},
    "suppliers": {"read": true},
    "locations": {"read": "district"},
    "users": {"read": "district"},
    "expiry_dashboard": {"read": "district"},
    "stock_dashboard": {"read": "district"},
    "scope": "district"
  }'::jsonb,
  true
),
(
  'Head Office Staff',
  'Head office staff with limited view access',
  '{
    "chemicals": {"read": "assigned"},
    "chemical_stock": {"read": "head_office"},
    "issuances": {"read": "assigned"},
    "receipts": {"read": "assigned"},
    "suppliers": {"read": true},
    "locations": {"read": "head_office"},
    "expiry_dashboard": {"read": "assigned"},
    "stock_dashboard": {"read": "head_office"},
    "scope": "head_office_staff"
  }'::jsonb,
  true
),
(
  'Regional Staff',
  'Regional staff with limited regional view access',
  '{
    "chemicals": {"read": "assigned"},
    "chemical_stock": {"read": "regional_staff"},
    "issuances": {"read": "assigned"},
    "receipts": {"read": "assigned"},
    "suppliers": {"read": true},
    "locations": {"read": "regional_staff"},
    "expiry_dashboard": {"read": "assigned"},
    "stock_dashboard": {"read": "regional_staff"},
    "scope": "regional_staff"
  }'::jsonb,
  true
),
(
  'District Staff',
  'District staff with limited district view access',
  '{
    "chemicals": {"read": "assigned"},
    "chemical_stock": {"read": "district_staff"},
    "issuances": {"read": "assigned"},
    "receipts": {"read": "assigned"},
    "suppliers": {"read": true},
    "locations": {"read": "district_staff"},
    "expiry_dashboard": {"read": "assigned"},
    "stock_dashboard": {"read": "district_staff"},
    "scope": "district_staff"
  }'::jsonb,
  true
)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  permissions = EXCLUDED.permissions,
  updated_at = NOW();

-- Create a table to track chemical assignments to staff
CREATE TABLE IF NOT EXISTS chemical_assignments (
  id SERIAL PRIMARY KEY,
  chemical_id INTEGER REFERENCES chemicals(id),
  user_id INTEGER REFERENCES qcc_users(id),
  assigned_by INTEGER REFERENCES qcc_users(id),
  assigned_date DATE DEFAULT CURRENT_DATE,
  status VARCHAR(20) DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_user_id ON chemical_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_chemical_id ON chemical_assignments(chemical_id);
CREATE INDEX IF NOT EXISTS idx_qcc_users_role_location ON qcc_users(role_id, location_id, region_id);

-- Enable Row Level Security on key tables
ALTER TABLE chemicals ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_issuances ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE qcc_users ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for chemicals table
CREATE POLICY "Admin can access all chemicals" ON chemicals
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM qcc_users u 
      JOIN user_roles r ON u.role_id = r.id 
      WHERE u.id = auth.uid()::integer AND r.name = 'Admin'
    )
  );

CREATE POLICY "Central Stores Keeper can access all chemicals" ON chemicals
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM qcc_users u 
      JOIN user_roles r ON u.role_id = r.id 
      WHERE u.id = auth.uid()::integer AND r.name = 'Head Office Central Stores Keeper'
    )
  );

CREATE POLICY "Regional Store Keeper can access regional chemicals" ON chemicals
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM qcc_users u 
      JOIN user_roles r ON u.role_id = r.id 
      WHERE u.id = auth.uid()::integer 
      AND r.name = 'Regional Store Keeper'
      AND (
        -- Can access chemicals from their region or districts under their region
        EXISTS (
          SELECT 1 FROM chemical_stock cs
          JOIN qcc_locations l ON cs.location_id = l.id
          WHERE cs.chemical_id = chemicals.id
          AND (l.region_id = u.region_id OR l.parent_location_id IN (
            SELECT id FROM qcc_locations WHERE region_id = u.region_id
          ))
        )
      )
    )
  );

CREATE POLICY "District Store Keeper can access district chemicals" ON chemicals
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM qcc_users u 
      JOIN user_roles r ON u.role_id = r.id 
      WHERE u.id = auth.uid()::integer 
      AND r.name = 'District Store Keeper'
      AND (
        -- Can access chemicals from their district
        EXISTS (
          SELECT 1 FROM chemical_stock cs
          WHERE cs.chemical_id = chemicals.id
          AND cs.location_id = u.location_id
        )
      )
    )
  );

CREATE POLICY "Staff can access assigned chemicals" ON chemicals
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM qcc_users u 
      JOIN user_roles r ON u.role_id = r.id 
      WHERE u.id = auth.uid()::integer 
      AND r.name IN ('Head Office Staff', 'Regional Staff', 'District Staff')
      AND (
        -- Can access chemicals assigned to them
        EXISTS (
          SELECT 1 FROM chemical_assignments ca
          WHERE ca.chemical_id = chemicals.id
          AND ca.user_id = u.id
          AND ca.status = 'active'
        )
      )
    )
  );

-- Create function to get user permissions
CREATE OR REPLACE FUNCTION get_user_permissions(user_id INTEGER)
RETURNS JSONB AS $$
DECLARE
  user_permissions JSONB;
BEGIN
  SELECT r.permissions INTO user_permissions
  FROM qcc_users u
  JOIN user_roles r ON u.role_id = r.id
  WHERE u.id = user_id AND u.status = 'active' AND r.active = true;
  
  RETURN COALESCE(user_permissions, '{}'::jsonb);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check if user can access location
CREATE OR REPLACE FUNCTION can_access_location(user_id INTEGER, target_location_id INTEGER)
RETURNS BOOLEAN AS $$
DECLARE
  user_role VARCHAR(100);
  user_region_id INTEGER;
  user_location_id INTEGER;
  target_region_id INTEGER;
  target_parent_location_id INTEGER;
BEGIN
  -- Get user details
  SELECT r.name, u.region_id, u.location_id
  INTO user_role, user_region_id, user_location_id
  FROM qcc_users u
  JOIN user_roles r ON u.role_id = r.id
  WHERE u.id = user_id;
  
  -- Get target location details
  SELECT region_id, parent_location_id
  INTO target_region_id, target_parent_location_id
  FROM qcc_locations
  WHERE id = target_location_id;
  
  -- Admin and Central Stores Keeper can access all locations
  IF user_role IN ('Admin', 'Head Office Central Stores Keeper') THEN
    RETURN TRUE;
  END IF;
  
  -- Regional Store Keeper can access their region and districts under it
  IF user_role = 'Regional Store Keeper' THEN
    RETURN target_region_id = user_region_id OR 
           target_parent_location_id IN (
             SELECT id FROM qcc_locations WHERE region_id = user_region_id
           );
  END IF;
  
  -- District Store Keeper can access their district
  IF user_role = 'District Store Keeper' THEN
    RETURN target_location_id = user_location_id;
  END IF;
  
  -- Staff can access their assigned location
  IF user_role IN ('Head Office Staff', 'Regional Staff', 'District Staff') THEN
    RETURN target_location_id = user_location_id;
  END IF;
  
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get accessible locations for a user
CREATE OR REPLACE FUNCTION get_accessible_locations(user_id INTEGER)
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
  
  -- Admin and Central Stores Keeper can access all locations
  IF user_role IN ('Admin', 'Head Office Central Stores Keeper') THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true;
  
  -- Regional Store Keeper can access their region and districts under it
  ELSIF user_role = 'Regional Store Keeper' THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true 
    AND (l.region_id = user_region_id OR l.parent_location_id IN (
      SELECT id FROM qcc_locations WHERE region_id = user_region_id
    ));
  
  -- District Store Keeper can access their district
  ELSIF user_role = 'District Store Keeper' THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true AND l.id = user_location_id;
  
  -- Staff can access their assigned location
  ELSIF user_role IN ('Head Office Staff', 'Regional Staff', 'District Staff') THEN
    RETURN QUERY
    SELECT l.id, l.name, l.type
    FROM qcc_locations l
    WHERE l.active = true AND l.id = user_location_id;
  END IF;
  
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update existing users to have proper role assignments (if they don't already)
UPDATE qcc_users SET role_id = (SELECT id FROM user_roles WHERE name = 'Admin' LIMIT 1)
WHERE email = 'admin@qcc.gov.gh' AND role_id IS NULL;

UPDATE qcc_users SET role_id = (SELECT id FROM user_roles WHERE name = 'Head Office Central Stores Keeper' LIMIT 1)
WHERE email = 'kwame.asante@qcc.gov.gh' AND role_id IS NULL;

UPDATE qcc_users SET role_id = (SELECT id FROM user_roles WHERE name = 'Regional Store Keeper' LIMIT 1)
WHERE email = 'ama.osei@qcc.gov.gh' AND role_id IS NULL;

UPDATE qcc_users SET role_id = (SELECT id FROM user_roles WHERE name = 'District Store Keeper' LIMIT 1)
WHERE email = 'kofi.mensah@qcc.gov.gh' AND role_id IS NULL;
