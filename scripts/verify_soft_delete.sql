-- ============================================================================
-- CHEMSTORE - Soft Delete Verification Script
-- ============================================================================
-- Run this script to verify all soft delete columns are properly configured
-- and to validate the implementation

-- 1. Verify soft delete columns exist on chemical_issuances
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns
WHERE table_name = 'chemical_issuances' 
  AND column_name IN ('is_deactivated', 'deactivated_at', 'deactivated_by')
ORDER BY column_name;

-- Expected output: 3 rows (is_deactivated, deactivated_at, deactivated_by)

-- 2. Verify soft delete columns exist on chemical_receipts
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns
WHERE table_name = 'chemical_receipts' 
  AND column_name IN ('is_deactivated', 'deactivated_at', 'deactivated_by')
ORDER BY column_name;

-- Expected output: 3 rows

-- 3. Verify soft delete columns exist on chemical_usage
SELECT 
  column_name, 
  data_type, 
  is_nullable
FROM information_schema.columns
WHERE table_name = 'chemical_usage' 
  AND column_name IN ('is_deactivated', 'deactivated_at', 'deactivated_by')
ORDER BY column_name;

-- Expected output: 3 rows

-- 4. Count active records per table (should exclude deactivated ones)
SELECT 
  'chemical_issuances' as table_name,
  COUNT(*) as active_count,
  COUNT(CASE WHEN is_deactivated = true THEN 1 END) as deactivated_count
FROM chemical_issuances;

-- 5. Count active receipts
SELECT 
  'chemical_receipts' as table_name,
  COUNT(*) as active_count,
  COUNT(CASE WHEN is_deactivated = true THEN 1 END) as deactivated_count
FROM chemical_receipts;

-- 6. Count active usage records
SELECT 
  'chemical_usage' as table_name,
  COUNT(*) as active_count,
  COUNT(CASE WHEN is_deactivated = true THEN 1 END) as deactivated_count
FROM chemical_usage;

-- 7. Find all deactivated records with timestamps (last 10)
SELECT 
  'chemical_issuances' as table_name,
  id,
  is_deactivated,
  deactivated_at,
  deactivated_by
FROM chemical_issuances
WHERE is_deactivated = true
ORDER BY deactivated_at DESC
LIMIT 10;

-- 8. Find all deactivated receipts with timestamps (last 10)
SELECT 
  'chemical_receipts' as table_name,
  id,
  is_deactivated,
  deactivated_at,
  deactivated_by
FROM chemical_receipts
WHERE is_deactivated = true
ORDER BY deactivated_at DESC
LIMIT 10;

-- 9. Find all deactivated usage records with timestamps (last 10)
SELECT 
  'chemical_usage' as table_name,
  id,
  is_deactivated,
  deactivated_at,
  deactivated_by
FROM chemical_usage
WHERE is_deactivated = true
ORDER BY deactivated_at DESC
LIMIT 10;

-- 10. Verify cascade deactivation (if issuance is deactivated, check related usage records)
-- Note: Replace <issuance_id> with an actual deactivated issuance ID
SELECT 
  cu.id,
  cu.issuance_id,
  cu.is_deactivated,
  cu.deactivated_at,
  ci.is_deactivated as issuance_deactivated
FROM chemical_usage cu
LEFT JOIN chemical_issuances ci ON cu.issuance_id = ci.id
WHERE ci.is_deactivated = true
  AND cu.is_deactivated = true
LIMIT 20;

-- Expected output: Shows all usage records are deactivated when their parent issuance is deactivated

-- ============================================================================
-- Manual Testing Scenarios
-- ============================================================================

-- Test 1: Simulate deactivating an issuance
-- UPDATE chemical_issuances 
-- SET is_deactivated = true, 
--     deactivated_at = NOW(),
--     deactivated_by = 1  -- Replace with actual user ID
-- WHERE id = <issuance_id>
-- LIMIT 1;

-- Verify the issuance is not returned in queries filtering out deactivated
-- SELECT * FROM chemical_issuances 
-- WHERE is_deactivated IS NULL OR is_deactivated = false;

-- Test 2: Verify research lab allocations filter
-- SELECT * FROM chemical_allocations_research
-- WHERE allocated_to_user_id = <user_id>
--   AND (is_deactivated IS NULL OR is_deactivated = false);

-- Test 3: Verify usage history filter
-- SELECT * FROM chemical_usage_log
-- WHERE chemical_allocation_id = <allocation_id>
--   AND (is_deactivated IS NULL OR is_deactivated = false);
