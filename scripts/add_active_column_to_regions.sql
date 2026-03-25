-- Add 'active' column to qcc_regions table if it doesn't exist
ALTER TABLE qcc_regions 
ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;

-- Update existing rows to be active by default
UPDATE qcc_regions SET active = true WHERE active IS NULL;
