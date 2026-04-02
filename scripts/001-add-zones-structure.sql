-- Migration: Add Zonal Structure
-- This creates zones to group districts (2+ districts per zone)
-- and adds Zonal Officer role for zone-level approvals

-- 1. Create zones table
CREATE TABLE IF NOT EXISTS zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE,
    region_id INTEGER REFERENCES qcc_regions(id) ON DELETE SET NULL,
    description TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Add zone_id to qcc_locations (for districts)
ALTER TABLE qcc_locations 
ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES zones(id) ON DELETE SET NULL;

-- 3. Add zone_id to qcc_users (for Zonal Officers)
ALTER TABLE qcc_users 
ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES zones(id) ON DELETE SET NULL;

-- 4. Create Zonal Officer role if it doesn't exist
INSERT INTO user_roles (name, description, permissions, active)
SELECT 
    'Zonal Officer',
    'Manages a zone of districts. Approves inter-district transfers within zone and forwards requisitions to Regional Manager.',
    '{
        "chemicals": {"create": false, "read": true, "update": false, "delete": false},
        "stock": {"create": false, "read": true, "update": false, "delete": false},
        "requisitions": {"create": false, "read": true, "update": true, "delete": false},
        "transfers": {"create": false, "read": true, "update": true, "delete": false},
        "users": {"create": false, "read": true, "update": false, "delete": false},
        "reports": {"create": false, "read": true, "update": false, "delete": false}
    }'::jsonb,
    true
WHERE NOT EXISTS (
    SELECT 1 FROM user_roles WHERE name = 'Zonal Officer'
);

-- 5. Create index for faster zone lookups
CREATE INDEX IF NOT EXISTS idx_qcc_locations_zone_id ON qcc_locations(zone_id);
CREATE INDEX IF NOT EXISTS idx_qcc_users_zone_id ON qcc_users(zone_id);
CREATE INDEX IF NOT EXISTS idx_zones_region_id ON zones(region_id);

-- 6. Add RLS policy for zones table
ALTER TABLE zones ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS "Allow all operations on zones" ON zones
    FOR ALL
    USING (true)
    WITH CHECK (true);

-- 7. Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_zones_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS zones_updated_at ON zones;
CREATE TRIGGER zones_updated_at
    BEFORE UPDATE ON zones
    FOR EACH ROW
    EXECUTE FUNCTION update_zones_updated_at();

-- Summary: This migration creates the zonal structure to group districts.
-- Each zone belongs to a region and contains 2+ districts.
-- Zonal Officers are assigned to zones and handle zone-level approvals.
