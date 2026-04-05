-- Clean up old batch inspection data, keeping only the latest inspection request
-- This script will:
-- 1. Delete old inspection_batches that are not from the most recent inspection_request
-- 2. Delete old chemical_batch_inspections records
-- 3. Keep the latest inspection request intact for confirmation

-- First, identify the most recent inspection request
WITH latest_inspection AS (
  SELECT id, created_at
  FROM inspection_requests
  ORDER BY created_at DESC
  LIMIT 1
)

-- Delete old inspection_batches (keep only batches from latest inspection)
DELETE FROM inspection_batches
WHERE inspection_id NOT IN (
  SELECT id FROM latest_inspection
);

-- Delete old chemical_batch_inspections (keep only records from latest inspection)
DELETE FROM chemical_batch_inspections
WHERE inspection_request_id NOT IN (
  SELECT id FROM latest_inspection
);

-- Verify: Show remaining inspection requests and their batches
SELECT 
  ir.id,
  ir.request_number,
  ir.created_at,
  COUNT(ib.id) as batch_count
FROM inspection_requests ir
LEFT JOIN inspection_batches ib ON ib.inspection_id = ir.id
GROUP BY ir.id, ir.request_number, ir.created_at
ORDER BY ir.created_at DESC;
