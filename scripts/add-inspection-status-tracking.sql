-- Add inspection status tracking for store_receipt_vouchers
-- This ensures that inspections marked completed are reflected in receipt status

-- 1. Add research_approval_status and research approval columns to inspection_batches
ALTER TABLE inspection_batches
ADD COLUMN IF NOT EXISTS research_approval_status character varying DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS research_approved_by integer,
ADD COLUMN IF NOT EXISTS research_approved_at timestamp with time zone;

-- 2. Add research_inspection_data JSONB for storing Research Department notes/rates/details
ALTER TABLE inspection_confirmations
ADD COLUMN IF NOT EXISTS research_inspection_data jsonb,
ADD COLUMN IF NOT EXISTS research_approval_status character varying DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS research_approved_by integer,
ADD COLUMN IF NOT EXISTS research_approved_at timestamp with time zone;

-- 3. Create trigger to auto-update inspection_status when inspection_batches are unlocked (completed)
-- This ensures store_receipt_vouchers.inspection_status updates when inspection_batches.unlocked_at is set
CREATE OR REPLACE FUNCTION update_receipt_inspection_status()
RETURNS TRIGGER AS $$
BEGIN
  -- When inspection batch is unlocked (completed), update all matching store receipts
  IF NEW.unlocked_at IS NOT NULL AND OLD.unlocked_at IS NULL THEN
    UPDATE store_receipt_vouchers
    SET inspection_status = 'inspected',
        inspection_date = NEW.unlocked_at
    WHERE inspection_request_id = NEW.inspection_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_receipt_inspection_status ON inspection_batches;
CREATE TRIGGER trg_update_receipt_inspection_status
  AFTER UPDATE ON inspection_batches
  FOR EACH ROW
  EXECUTE FUNCTION update_receipt_inspection_status();

-- 4. Create indexes for faster lookups on inspection status
CREATE INDEX IF NOT EXISTS idx_store_receipt_inspection_status 
  ON store_receipt_vouchers(inspection_status);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_research_status 
  ON inspection_batches(research_approval_status);

-- 5. Create view for issuance blocking logic - checks if chemical is ready for issuance
-- Chemical can only be issued if Head Office inspection is complete AND Research approval is complete
CREATE OR REPLACE VIEW chemical_issuance_approval_status AS
SELECT 
  ib.id as batch_id,
  ib.chemical_id,
  ib.batch_number,
  ib.location_id,
  CASE 
    WHEN ib.unlocked_at IS NOT NULL THEN 'head_office_completed'
    ELSE 'pending'
  END as head_office_inspection_status,
  COALESCE(ib.research_approval_status, 'pending') as research_approval_status,
  CASE 
    WHEN ib.unlocked_at IS NOT NULL AND ib.research_approval_status = 'approved' THEN true
    ELSE false
  END as can_be_issued
FROM inspection_batches ib;

-- 6. Backfill: Mark all store receipts with completed head office inspections
UPDATE store_receipt_vouchers srv
SET inspection_status = 'inspected'
WHERE inspection_request_id IN (
  SELECT ib.inspection_id FROM inspection_batches ib
  WHERE ib.unlocked_at IS NOT NULL
) AND inspection_status IS NULL;

COMMIT;
