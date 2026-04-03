-- Add columns to preparation_rates table to track storekeeper rate entry
ALTER TABLE preparation_rates
ADD COLUMN IF NOT EXISTS storekeeper_rate_added_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS storekeeper_rate_added_by INTEGER,
ADD COLUMN IF NOT EXISTS storekeeper_confirmation_timestamp TIMESTAMP WITH TIME ZONE;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_preparation_rates_storekeeper_added 
ON preparation_rates(storekeeper_rate_added_at) 
WHERE storekeeper_rate_added_at IS NOT NULL;

-- Create index for inspection_id lookups
CREATE INDEX IF NOT EXISTS idx_preparation_rates_inspection_id 
ON preparation_rates(inspection_id) 
WHERE inspection_id IS NOT NULL;
