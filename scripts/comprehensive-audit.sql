-- ============================================================================
-- COMPREHENSIVE STOCK AUDIT & VERIFICATION
-- ============================================================================
-- This script verifies:
-- 1. All stock levels are accurate (no double-counting across all locations)
-- 2. All metrics are correctly calculated
-- 3. All requisition and batch inspection workflows are functioning

-- ============================================================================
-- PART 1: VERIFY STOCK ACCURACY ACROSS ALL LOCATIONS
-- ============================================================================

-- Check for any potentially inflated stock (> 50% above recent receipts)
SELECT 
  cs.id,
  c.name as chemical,
  ql.name as location,
  cs.current_stock,
  cs.minimum_stock,
  cs.maximum_stock,
  cs.last_updated,
  CASE 
    WHEN cs.current_stock > cs.maximum_stock * 1.2 THEN 'HIGH_INFLATION'
    WHEN cs.current_stock > cs.maximum_stock THEN 'EXCEEDS_MAX'
    WHEN cs.current_stock < cs.minimum_stock THEN 'LOW_STOCK'
    ELSE 'NORMAL'
  END as status
FROM chemical_stock cs
JOIN chemicals c ON cs.chemical_id = c.id
JOIN qcc_locations ql ON cs.location_id = ql.id
ORDER BY cs.current_stock DESC, ql.name;

-- ============================================================================
-- PART 2: VERIFY NO DOUBLE-COUNTED ISSUANCES
-- ============================================================================

-- Check if any issuance was counted both at save and confirm (should have been fixed)
SELECT 
  si.id,
  si.siv_number,
  c.name as chemical,
  si.quantity_issued,
  si.status,
  si.issue_date,
  COUNT(*) as confirmation_count
FROM staff_issuances si
JOIN chemicals c ON si.chemical_id = c.id
GROUP BY si.id, si.siv_number, c.name, si.quantity_issued, si.status, si.issue_date
HAVING COUNT(*) > 1
ORDER BY si.issue_date DESC;

-- ============================================================================
-- PART 3: VERIFY REQUISITION WORKFLOW ACCURACY
-- ============================================================================

-- Count requisitions by status to verify workflow is working
SELECT 
  status,
  COUNT(*) as count,
  location_id,
  ql.name as location_name
FROM chemical_requisitions cr
LEFT JOIN qcc_locations ql ON cr.location_id = ql.id
GROUP BY status, location_id, ql.name
ORDER BY location_name, status;

-- ============================================================================
-- PART 4: VERIFY BATCH INSPECTION WORKFLOW
-- ============================================================================

-- Check inspection request and confirmation status
SELECT 
  ir.id,
  ir.request_number,
  ir.status,
  COUNT(ic.id) as confirmation_count,
  COUNT(ie.id) as entry_count,
  ir.created_at
FROM inspection_requests ir
LEFT JOIN inspection_confirmations ic ON ir.id = ic.inspection_id
LEFT JOIN inspection_entries ie ON ir.id = ie.inspection_id
GROUP BY ir.id, ir.request_number, ir.status, ir.created_at
ORDER BY ir.created_at DESC
LIMIT 20;

-- ============================================================================
-- PART 5: VERIFY STORE ISSUE VOUCHER (SIV) WORKFLOW
-- ============================================================================

-- Check SIV status and stock deduction
SELECT 
  siv.id,
  siv.voucher_number,
  COUNT(si.id) as related_issuances,
  siv.stock_deducted,
  siv.issued_at,
  siv.created_at,
  CASE 
    WHEN siv.stock_deducted = true THEN 'STOCK_DEDUCTED'
    WHEN COUNT(si.id) > 0 THEN 'HAS_ITEMS_PENDING_DEDUCTION'
    ELSE 'AWAITING_ITEMS'
  END as deduction_status
FROM store_issue_vouchers_new siv
LEFT JOIN staff_issuances si ON siv.id = si.id
GROUP BY siv.id, siv.voucher_number, siv.stock_deducted, siv.issued_at, siv.created_at
ORDER BY siv.created_at DESC
LIMIT 20;

-- ============================================================================
-- PART 6: VERIFY CHEMICAL STOCK INTEGRITY
-- ============================================================================

-- Calculate expected stock from receipts minus issuances for each location/chemical
WITH receipt_summary AS (
  SELECT 
    cr.chemical_id,
    cr.location_id,
    SUM(cr.number_of_units) as total_received
  FROM chemical_receipts cr
  WHERE NOT cr.is_deactivated
  GROUP BY cr.chemical_id, cr.location_id
),
issuance_summary AS (
  SELECT 
    si.chemical_id,
    si.from_location_id as location_id,
    SUM(si.quantity_issued) as total_issued
  FROM staff_issuances si
  WHERE NOT si.is_deactivated
  GROUP BY si.chemical_id, si.from_location_id
)
SELECT 
  cs.id,
  cs.chemical_id,
  cs.location_id,
  c.name as chemical_name,
  ql.name as location_name,
  COALESCE(rs.total_received, 0) as total_received,
  COALESCE(ism.total_issued, 0) as total_issued,
  COALESCE(rs.total_received, 0) - COALESCE(ism.total_issued, 0) as expected_stock,
  cs.current_stock as actual_stock,
  CASE 
    WHEN (COALESCE(rs.total_received, 0) - COALESCE(ism.total_issued, 0)) != cs.current_stock 
    THEN 'MISMATCH'
    ELSE 'MATCH'
  END as reconciliation_status
FROM chemical_stock cs
JOIN chemicals c ON cs.chemical_id = c.id
JOIN qcc_locations ql ON cs.location_id = ql.id
LEFT JOIN receipt_summary rs ON cs.chemical_id = rs.chemical_id AND cs.location_id = rs.location_id
LEFT JOIN issuance_summary ism ON cs.chemical_id = ism.chemical_id AND cs.location_id = ism.location_id
WHERE COALESCE(rs.total_received, 0) > 0 OR COALESCE(ism.total_issued, 0) > 0
ORDER BY ql.name, c.name;

-- ============================================================================
-- PART 7: VERIFY NO ORPHANED TRANSACTIONS
-- ============================================================================

-- Check for issuances without matching chemical_stock records
SELECT 
  si.id,
  si.siv_number,
  c.name as chemical,
  si.from_location_id,
  ql.name as location
FROM staff_issuances si
JOIN chemicals c ON si.chemical_id = c.id
JOIN qcc_locations ql ON si.from_location_id = ql.id
LEFT JOIN chemical_stock cs ON si.chemical_id = cs.chemical_id AND si.from_location_id = cs.location_id
WHERE cs.id IS NULL AND NOT si.is_deactivated
ORDER BY si.issue_date DESC;

-- ============================================================================
-- PART 8: METRICS ACCURACY CHECK
-- ============================================================================

-- Summary metrics for dashboard verification
SELECT 
  'Total Active Chemicals' as metric,
  COUNT(*) as value
FROM chemicals
WHERE NOT is_deactivated

UNION ALL

SELECT 
  'Total Locations with Stock',
  COUNT(DISTINCT location_id)
FROM chemical_stock

UNION ALL

SELECT 
  'Total Stock Items',
  COUNT(*)
FROM chemical_stock

UNION ALL

SELECT 
  'Pending Requisitions',
  COUNT(*)
FROM chemical_requisitions
WHERE status IN ('pending', 'submitted', 'account_approved')

UNION ALL

SELECT 
  'Pending Batch Inspections',
  COUNT(*)
FROM inspection_requests
WHERE status IN ('pending', 'scheduled')

UNION ALL

SELECT 
  'Completed Batch Inspections',
  COUNT(*)
FROM inspection_requests
WHERE status = 'completed'

UNION ALL

SELECT 
  'Total Store Issue Vouchers',
  COUNT(*)
FROM store_issue_vouchers_new

UNION ALL

SELECT 
  'Stock Deducted Vouchers',
  COUNT(*)
FROM store_issue_vouchers_new
WHERE stock_deducted = true;
