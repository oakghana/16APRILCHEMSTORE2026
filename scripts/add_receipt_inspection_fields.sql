-- Add inspection-related fields to store_receipt_vouchers table
-- These fields track whether a receipt has been inspected by the Head Office inspection team

ALTER TABLE store_receipt_vouchers
ADD COLUMN IF NOT EXISTS inspection_status VARCHAR(50) DEFAULT 'pending' CHECK (inspection_status IN ('pending', 'in_progress', 'approved', 'rejected')),
ADD COLUMN IF NOT EXISTS inspected_by INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS inspection_date TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS inspection_notes TEXT,
ADD COLUMN IF NOT EXISTS inspection_request_id UUID;

-- Create an index on inspection_status for faster queries
CREATE INDEX IF NOT EXISTS idx_store_receipt_inspection_status ON store_receipt_vouchers(inspection_status);
CREATE INDEX IF NOT EXISTS idx_store_receipt_inspected_by ON store_receipt_vouchers(inspected_by);
