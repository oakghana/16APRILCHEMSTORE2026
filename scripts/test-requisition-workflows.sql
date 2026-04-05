-- Requisition Workflow Simulation Tests
-- This script tests all three approval workflows

-- ============================================
-- 1. HEAD OFFICE WORKFLOW TEST
-- ============================================
-- Flow: Requester → HOD → HO Executive → HO Account Head → Central SK (issues)
-- Statuses: pending → hod_approved → ho_approved → account_approved → issued

-- Check for HO pending requisitions (HOD should see these)
SELECT 
  id, 
  requisition_number, 
  status, 
  requested_by,
  location_id,
  hod_id,
  executive_id,
  account_head_id,
  'HOD should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'pending'
  AND hod_id IS NULL
  AND location_id IN (SELECT id FROM qcc_locations WHERE type ILIKE '%head%office%' OR type = 'HO')
LIMIT 5;

-- Check for hod_approved requisitions (HO Executive should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  hod_id,
  executive_id,
  'HO Executive should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'hod_approved'
  AND executive_id IS NULL
LIMIT 5;

-- Check for ho_approved requisitions (Account Head should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  executive_id,
  account_head_id,
  'Account Head should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'ho_approved'
  AND account_head_id IS NULL
LIMIT 5;

-- Check for account_approved requisitions (Central SK should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  account_head_id,
  'Central SK should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'account_approved'
LIMIT 5;

-- ============================================
-- 2. REGIONAL WORKFLOW TEST
-- ============================================
-- Flow: Requester → Regional Manager → Regional Store Keeper (issues)
-- Statuses: pending → regional_approved → issued

-- Check for pending regional requisitions (Regional Manager should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  location_id,
  regional_manager_id,
  'Regional Manager should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'pending'
  AND regional_manager_id IS NULL
  AND location_id IN (SELECT id FROM qcc_locations WHERE type ILIKE '%regional%')
LIMIT 5;

-- Check for regional_approved requisitions (Regional SK should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  regional_manager_id,
  regional_store_keeper_id,
  'Regional SK should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'regional_approved'
LIMIT 5;

-- ============================================
-- 3. DISTRICT/ZONAL WORKFLOW TEST
-- ============================================
-- Flow: Requester → District Officer/Zonal Head (approves AND issues)
-- Statuses: pending → issued

-- Check for pending district requisitions (District Officer should see these)
SELECT 
  id, 
  requisition_number, 
  status,
  location_id,
  district_officer_id,
  'District Officer should see' as expected_viewer
FROM chemical_requisitions
WHERE status = 'pending'
  AND district_officer_id IS NULL
  AND location_id IN (SELECT id FROM qcc_locations WHERE type ILIKE '%district%')
LIMIT 5;

-- ============================================
-- SUMMARY COUNTS
-- ============================================
SELECT 
  status,
  COUNT(*) as count,
  CASE 
    WHEN status = 'pending' THEN 'HOD / Regional Manager / District Officer (depending on location)'
    WHEN status = 'hod_approved' THEN 'HO Executive'
    WHEN status = 'ho_approved' THEN 'Account Head'
    WHEN status = 'account_approved' THEN 'Central Store Keeper'
    WHEN status = 'regional_approved' THEN 'Regional Store Keeper'
    WHEN status = 'issued' THEN 'COMPLETED - No further action needed'
    ELSE 'Unknown'
  END as next_approver
FROM chemical_requisitions
GROUP BY status
ORDER BY count DESC;

-- ============================================
-- FIND BLOCKED REQUISITIONS
-- ============================================
-- These are requisitions that might be stuck in incorrect states

-- Requisitions with unexpected statuses
SELECT 
  id, 
  requisition_number, 
  status,
  created_at,
  'Unexpected status - may need manual fix' as issue
FROM chemical_requisitions
WHERE status NOT IN ('pending', 'hod_approved', 'ho_approved', 'account_approved', 'regional_approved', 'issued', 'rejected')
LIMIT 10;

-- OLD district_approved or zonal_approved statuses that are no longer used
-- These need to be migrated to 'issued' since District Officer now issues directly
SELECT 
  id, 
  requisition_number, 
  status,
  'OLD workflow status - should migrate to issued' as issue
FROM chemical_requisitions
WHERE status IN ('district_approved', 'zonal_approved')
LIMIT 10;
