-- Add issued_at column to track when batches were issued to staff
ALTER TABLE inspection_batches 
ADD COLUMN IF NOT EXISTS issued_at TIMESTAMP WITH TIME ZONE;

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_inspection_batches_issued_at 
ON inspection_batches(issued_at) 
WHERE issued_at IS NOT NULL;
