-- Add missing siv_number column to chemical_receipts table
ALTER TABLE chemical_receipts 
ADD COLUMN IF NOT EXISTS siv_number character varying;

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_siv_number 
ON chemical_receipts(siv_number);

-- Update existing records to have a default SIV number format
UPDATE chemical_receipts 
SET siv_number = 'SIV-' || LPAD(id::text, 6, '0')
WHERE siv_number IS NULL;
