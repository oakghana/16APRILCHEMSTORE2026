-- Add rejection columns to inspection_confirmations table
ALTER TABLE inspection_confirmations
ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
ADD COLUMN IF NOT EXISTS rejection_submitted_at TIMESTAMP WITH TIME ZONE;

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_inspection_confirmations_department_status 
ON inspection_confirmations(inspection_id, department, confirmed_at, rejection_reason);

-- Update any existing confirmations to ensure consistency
UPDATE inspection_confirmations
SET rejection_reason = NULL
WHERE rejection_reason = '' OR (confirmed_at IS NOT NULL AND rejection_reason IS NOT NULL);
