-- Add soft delete support to CHEMSTORE
-- This migration adds is_deactivated and deactivated_at columns to key tables
-- Enables audit trail and change tracking instead of permanent deletions

-- Add soft delete columns to chemicals table
ALTER TABLE chemicals
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER REFERENCES qcc_users(id);

-- Add soft delete columns to chemical_categories table
ALTER TABLE chemical_categories
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER REFERENCES qcc_users(id);

-- Add soft delete columns to chemical_assignments table
ALTER TABLE chemical_assignments
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS supervisor_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS research_purpose TEXT;

-- Add soft delete columns to suppliers table
ALTER TABLE suppliers
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER REFERENCES qcc_users(id);

-- Add soft delete columns to qcc_users table
ALTER TABLE qcc_users
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER REFERENCES qcc_users(id);

-- Create indexes for performance on deactivation queries
CREATE INDEX IF NOT EXISTS idx_chemicals_is_deactivated ON chemicals(is_deactivated);
CREATE INDEX IF NOT EXISTS idx_chemical_categories_is_deactivated ON chemical_categories(is_deactivated);
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_is_deactivated ON chemical_assignments(is_deactivated);
CREATE INDEX IF NOT EXISTS idx_suppliers_is_deactivated ON suppliers(is_deactivated);
CREATE INDEX IF NOT EXISTS idx_qcc_users_is_deactivated ON qcc_users(is_deactivated);

-- Create indexes for audit trail queries
CREATE INDEX IF NOT EXISTS idx_chemicals_deactivated_at ON chemicals(deactivated_at);
CREATE INDEX IF NOT EXISTS idx_chemical_categories_deactivated_at ON chemical_categories(deactivated_at);
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_deactivated_at ON chemical_assignments(deactivated_at);
CREATE INDEX IF NOT EXISTS idx_suppliers_deactivated_at ON suppliers(deactivated_at);
CREATE INDEX IF NOT EXISTS idx_qcc_users_deactivated_at ON qcc_users(deactivated_at);

-- Add comment for documentation
COMMENT ON COLUMN chemicals.is_deactivated IS 'Soft delete flag - true means record is deactivated (not deleted)';
COMMENT ON COLUMN chemicals.deactivated_at IS 'Timestamp when the record was deactivated';
COMMENT ON COLUMN chemicals.deactivated_by IS 'User ID of who deactivated the record';
