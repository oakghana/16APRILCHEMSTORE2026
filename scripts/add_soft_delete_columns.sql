-- Add soft delete columns to tables that don't have them yet

-- Add is_deactivated and deactivated_at to chemical_issuances
ALTER TABLE chemical_issuances 
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER;

-- Add is_deactivated and deactivated_at to chemical_receipts
ALTER TABLE chemical_receipts 
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER;

-- Add is_deactivated and deactivated_at to chemical_usage
ALTER TABLE chemical_usage 
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deactivated_by INTEGER;

-- Create indexes for better query performance on soft delete columns
CREATE INDEX IF NOT EXISTS idx_chemical_issuances_deactivated ON chemical_issuances(is_deactivated) WHERE is_deactivated = TRUE;
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_deactivated ON chemical_receipts(is_deactivated) WHERE is_deactivated = TRUE;
CREATE INDEX IF NOT EXISTS idx_chemical_usage_deactivated ON chemical_usage(is_deactivated) WHERE is_deactivated = TRUE;
