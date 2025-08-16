-- Rebuilding users schema with proper role structure for QCC CHEMSTORE
-- Drop existing tables if they exist
DROP TABLE IF EXISTS qcc_users CASCADE;
DROP TABLE IF EXISTS user_roles CASCADE;

-- Create user_roles table first
CREATE TABLE user_roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    permissions JSONB DEFAULT '{}',
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create qcc_users table
CREATE TABLE qcc_users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role_id INTEGER REFERENCES user_roles(id),
    location_id INTEGER REFERENCES qcc_locations(id),
    region_id INTEGER REFERENCES qcc_regions(id),
    employee_id VARCHAR(50) UNIQUE,
    department VARCHAR(100),
    status VARCHAR(20) DEFAULT 'active',
    last_login TIMESTAMP WITH TIME ZONE,
    password_hash VARCHAR(255), -- For future authentication
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert user roles
INSERT INTO user_roles (name, description, permissions) VALUES
('Admin', 'System Administrator with full access', '{"all": true}'),
('Head Office Central Stores Keeper', 'Manages central stores at head office', '{"chemicals": "full", "issuance": "full", "receipts": "full", "reports": "full"}'),
('Regional Store Keeper', 'Manages stores at regional level', '{"chemicals": "read", "issuance": "full", "receipts": "full", "reports": "regional"}'),
('District Store Keeper', 'Manages stores at district level', '{"chemicals": "read", "issuance": "limited", "receipts": "limited", "reports": "district"}'),
('Head Office Staff', 'General staff at head office', '{"chemicals": "read", "reports": "limited"}'),
('Regional Staff', 'General staff at regional level', '{"chemicals": "read", "reports": "regional_limited"}'),
('District Staff', 'General staff at district level', '{"chemicals": "read", "reports": "district_limited"}');

-- Create indexes for better performance
CREATE INDEX idx_qcc_users_email ON qcc_users(email);
CREATE INDEX idx_qcc_users_role_id ON qcc_users(role_id);
CREATE INDEX idx_qcc_users_location_id ON qcc_users(location_id);
CREATE INDEX idx_qcc_users_status ON qcc_users(status);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_qcc_users_updated_at BEFORE UPDATE ON qcc_users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_roles_updated_at BEFORE UPDATE ON user_roles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
