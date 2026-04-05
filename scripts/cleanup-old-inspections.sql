-- Clean up old batch inspection data, keeping only the latest inspection request
-- This script will:
-- 1. Delete old inspection_batches that are not from the most recent inspection_request
-- 2. Delete old chemical_batch_inspections records
-- 3. Keep the latest inspection request intact for confirmation

-- Get the latest inspection request ID first
-- Step 1: Delete inspection_batches for older inspection requests
DELETE FROM inspection_batches
WHERE inspection_id NOT IN (
  SELECT id FROM inspection_requests 
  ORDER BY created_at DESC 
  LIMIT 1
);

-- Step 2: Delete old chemical_batch_inspections (keep only records from latest inspection)
DELETE FROM chemical_batch_inspections
WHERE inspection_request_id NOT IN (
  SELECT id FROM inspection_requests
  ORDER BY created_at DESC 
  LIMIT 1
);

-- Step 3: Delete old inspection_requests (keep only the latest one)
DELETE FROM inspection_requests
WHERE id NOT IN (
  SELECT id FROM inspection_requests
  ORDER BY created_at DESC 
  LIMIT 1
);

-- Verify: Show remaining inspection requests
SELECT id, request_number, created_at, status FROM inspection_requests;

