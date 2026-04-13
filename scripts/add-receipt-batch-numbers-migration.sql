-- Migration: store receipt batch numbers directly on inspection_requests
-- This creates a direct, reliable link between an inspection request and the
-- receipt batch numbers it was raised for (e.g. QCC-BAT-00007).
-- The existing inspection_batches table keeps the detailed per-chemical rows;
-- the new receipt_batch_numbers column is a denormalised array that lets the
-- receipt list UI query inspection status without having to traverse through
-- inspection_batches (which may be restricted by RLS for some roles).
--
-- Run once in Supabase SQL Editor. Safe to re-run (ADD COLUMN IF NOT EXISTS).

-- 1. Add the column
ALTER TABLE inspection_requests
  ADD COLUMN IF NOT EXISTS receipt_batch_numbers text[] DEFAULT '{}';

-- 2. Back-fill from existing inspection_batches rows so historical records work
UPDATE inspection_requests ir
SET receipt_batch_numbers = (
  SELECT ARRAY_AGG(DISTINCT ib.batch_number ORDER BY ib.batch_number)
  FROM   inspection_batches ib
  WHERE  ib.inspection_id = ir.id
    AND  ib.batch_number  IS NOT NULL
    AND  ib.batch_number  <> ''
)
WHERE EXISTS (
  SELECT 1 FROM inspection_batches ib2
  WHERE  ib2.inspection_id = ir.id
    AND  ib2.batch_number  IS NOT NULL
    AND  ib2.batch_number  <> ''
);

-- 3. Quick verification
SELECT
  id,
  request_number,
  status,
  receipt_batch_numbers
FROM inspection_requests
ORDER BY created_at DESC
LIMIT 20;
