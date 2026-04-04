-- Ensure region-based routing columns exist in all request tables

-- 1. stock_restock_requests - Add regional manager routing columns
ALTER TABLE stock_restock_requests 
ADD COLUMN IF NOT EXISTS regional_manager_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS regional_status CHARACTER VARYING DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS regional_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS regional_notes TEXT;

-- Add index for regional_manager_id for faster queries
CREATE INDEX IF NOT EXISTS idx_stock_restock_regional_manager 
ON stock_restock_requests(regional_manager_id, regional_status);

-- 2. request_and_approval_workflow - Ensure regional routing columns
ALTER TABLE request_and_approval_workflow
ADD COLUMN IF NOT EXISTS regional_manager_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS regional_manager_approval CHARACTER VARYING DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS regional_manager_approved_at TIMESTAMP WITHOUT TIME ZONE,
ADD COLUMN IF NOT EXISTS regional_manager_notes TEXT;

-- Add index
CREATE INDEX IF NOT EXISTS idx_request_workflow_regional_manager 
ON request_and_approval_workflow(regional_manager_id, regional_manager_approval);

-- 3. stock_transfer_requests - Add regional manager for approval
ALTER TABLE stock_transfer_requests
ADD COLUMN IF NOT EXISTS regional_manager_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS regional_approval_status CHARACTER VARYING DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS regional_approved_at TIMESTAMP WITH TIME ZONE;

-- 4. goods_return_requests - Add regional manager routing
ALTER TABLE goods_return_requests
ADD COLUMN IF NOT EXISTS regional_manager_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS regional_status CHARACTER VARYING DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS regional_approved_at TIMESTAMP WITH TIME ZONE;

-- 5. Ensure qcc_locations has region_id properly configured
ALTER TABLE qcc_locations
ADD COLUMN IF NOT EXISTS region_id INTEGER REFERENCES qcc_regions(id);

-- Add index for region lookups
CREATE INDEX IF NOT EXISTS idx_qcc_locations_region 
ON qcc_locations(region_id);

-- Create a view for region-based location hierarchy (helps with validation)
DROP VIEW IF EXISTS location_region_hierarchy CASCADE;

CREATE VIEW location_region_hierarchy AS
SELECT 
  l.id as location_id,
  l.name as location_name,
  l.type as location_type,
  l.region_id,
  r.name as region_name,
  u.id as regional_manager_id,
  u.full_name as regional_manager_name,
  u.email as regional_manager_email,
  CASE 
    WHEN u.is_deactivated = true THEN false
    ELSE true
  END as has_active_rm
FROM qcc_locations l
LEFT JOIN qcc_regions r ON l.region_id = r.id
LEFT JOIN qcc_users u ON r.id = u.region_id 
  AND u.user_roles::text ILIKE '%regional manager%'
  AND u.is_deactivated = false
WHERE l.type IN ('district', 'zonal', 'zone');

-- Create a validation view to identify configuration issues
DROP VIEW IF EXISTS region_configuration_issues CASCADE;

CREATE VIEW region_configuration_issues AS
-- Issue 1: Districts/Zones without regions
SELECT 
  'MISSING_REGION' as issue_type,
  l.id as location_id,
  l.name as description,
  'District/Zone not linked to any region' as detail
FROM qcc_locations l
WHERE l.type IN ('district', 'zonal', 'zone')
  AND l.active = true
  AND l.region_id IS NULL

UNION ALL

-- Issue 2: Regions without Regional Manager
SELECT
  'MISSING_REGIONAL_MANAGER' as issue_type,
  r.id as location_id,
  r.name as description,
  'Region has no active Regional Manager' as detail
FROM qcc_regions r
WHERE r.active = true
  AND r.id NOT IN (
    SELECT DISTINCT u.region_id 
    FROM qcc_users u 
    WHERE u.is_deactivated = false
      AND u.user_roles::text ILIKE '%regional manager%'
  );

-- Grant appropriate access
GRANT SELECT ON location_region_hierarchy TO authenticated;
GRANT SELECT ON region_configuration_issues TO authenticated;

-- Create function to get regional manager for a location
CREATE OR REPLACE FUNCTION get_regional_manager_for_location(p_location_id INTEGER)
RETURNS TABLE (
  regional_manager_id INTEGER,
  regional_manager_name CHARACTER VARYING,
  regional_manager_email CHARACTER VARYING,
  region_id INTEGER,
  region_name CHARACTER VARYING
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    u.full_name,
    u.email,
    r.id,
    r.name
  FROM qcc_locations l
  LEFT JOIN qcc_regions r ON l.region_id = r.id
  LEFT JOIN qcc_users u ON r.id = u.region_id
    AND u.is_deactivated = false
  WHERE l.id = p_location_id
    AND u.user_roles::text ILIKE '%regional manager%'
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Create function to validate region configuration for a location
CREATE OR REPLACE FUNCTION validate_region_config(p_location_id INTEGER)
RETURNS TABLE (
  is_valid BOOLEAN,
  region_name CHARACTER VARYING,
  regional_manager_id INTEGER,
  regional_manager_name CHARACTER VARYING,
  error_message TEXT
) AS $$
BEGIN
  RETURN QUERY
  WITH location_check AS (
    SELECT 
      l.region_id,
      l.name as location_name
    FROM qcc_locations l
    WHERE l.id = p_location_id
  ),
  region_check AS (
    SELECT 
      r.id,
      r.name,
      (SELECT COUNT(*) FROM qcc_users u 
       WHERE u.region_id = r.id 
         AND u.is_deactivated = false
         AND u.user_roles::text ILIKE '%regional manager%') as rm_count
    FROM qcc_regions r
    WHERE r.id = (SELECT region_id FROM location_check)
  ),
  rm_check AS (
    SELECT 
      u.id,
      u.full_name
    FROM qcc_users u
    WHERE u.region_id = (SELECT id FROM region_check)
      AND u.is_deactivated = false
      AND u.user_roles::text ILIKE '%regional manager%'
    LIMIT 1
  )
  SELECT
    CASE
      WHEN (SELECT region_id FROM location_check) IS NULL THEN false
      WHEN (SELECT rm_count FROM region_check) = 0 THEN false
      ELSE true
    END as is_valid,
    (SELECT name FROM region_check) as region_name,
    (SELECT id FROM rm_check) as regional_manager_id,
    (SELECT full_name FROM rm_check) as regional_manager_name,
    CASE
      WHEN (SELECT region_id FROM location_check) IS NULL THEN 'Location not linked to any region'
      WHEN (SELECT rm_count FROM region_check) = 0 THEN 'Region has no active Regional Manager'
      ELSE NULL
    END as error_message;
END;
$$ LANGUAGE plpgsql;

-- Create RLS policies for regional manager visibility
ALTER TABLE qcc_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE qcc_regions ENABLE ROW LEVEL SECURITY;

-- Users can view all locations (for routing purposes)
DROP POLICY IF EXISTS locations_read_all ON qcc_locations;
CREATE POLICY locations_read_all ON qcc_locations
  FOR SELECT
  USING (true);

-- Users can view all regions
DROP POLICY IF EXISTS regions_read_all ON qcc_regions;
CREATE POLICY regions_read_all ON qcc_regions
  FOR SELECT
  USING (true);

-- Log the migration completion
SELECT 'Region-based routing setup complete!' as status;
