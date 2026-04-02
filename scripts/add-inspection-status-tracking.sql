-- Add inspection status tracking to store_receipt_vouchers
-- This links completed batch inspections to the store receipt vouchers

-- 1. Add inspection_status column if it doesn't exist
ALTER TABLE store_receipt_vouchers
ADD COLUMN IF NOT EXISTS inspection_status TEXT DEFAULT 'Not Inspected'
  CHECK (inspection_status IN ('Not Inspected', 'Inspected', 'Pending'));

-- 2. Add research_approval_status column for Research Department approval workflow
ALTER TABLE batch_inspection_confirmations
ADD COLUMN IF NOT EXISTS research_approval_status TEXT DEFAULT 'pending'
  CHECK (research_approval_status IN ('pending', 'approved', 'rejected'));

-- 3. Add research_inspection_data JSONB for storing Research Department notes/rates
ALTER TABLE batch_inspection_confirmations
ADD COLUMN IF NOT EXISTS research_inspection_data JSONB;

-- 4. Create trigger to auto-update inspection_status when batch inspection is completed
-- This ensures store_receipt_vouchers.inspection_status updates when batch_inspection_confirmations.status = 'completed'
CREATE OR REPLACE FUNCTION update_receipt_inspection_status()
RETURNS TRIGGER AS $$
BEGIN
  -- When batch inspection is marked as completed, update all matching store receipts
  IF NEW.status = 'completed' THEN
    UPDATE store_receipt_vouchers
    SET inspection_status = 'Inspected'
    WHERE batch_id = NEW.batch_id
      OR (chemical_id = (
            SELECT chemical_id FROM inspection_batches WHERE id = NEW.batch_id
          )
          AND receipt_date >= NOW() - INTERVAL '30 days'); -- Recent receipts only
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_receipt_inspection ON batch_inspection_confirmations;
CREATE TRIGGER trg_update_receipt_inspection
  AFTER UPDATE ON batch_inspection_confirmations
  FOR EACH ROW
  EXECUTE FUNCTION update_receipt_inspection_status();

-- 5. Create index for faster lookups on inspection status
CREATE INDEX IF NOT EXISTS idx_store_receipt_inspection_status 
  ON store_receipt_vouchers(inspection_status);

CREATE INDEX IF NOT EXISTS idx_batch_inspection_research_status 
  ON batch_inspection_confirmations(research_approval_status);

-- 6. Backfill: Mark all store receipts with completed inspections as 'Inspected'
UPDATE store_receipt_vouchers srv
SET inspection_status = 'Inspected'
WHERE EXISTS (
  SELECT 1 FROM inspection_batches ib
  WHERE ib.chemical_id = srv.chemical_id
    AND ib.unlocked_at IS NOT NULL
    AND srv.receipt_date >= NOW() - INTERVAL '90 days'
);

COMMIT;
