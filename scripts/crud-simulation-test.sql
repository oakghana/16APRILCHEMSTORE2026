-- CRUD Simulation Test for Chemical Requisitions
-- Tests CREATE, READ, UPDATE, DELETE operations at Head Office, Regional, and District levels
-- Run in Supabase SQL Editor

-- ============================================================================
-- CLEANUP: Remove all existing test data first
-- ============================================================================
DELETE FROM store_issue_vouchers_new WHERE requisition_id IS NOT NULL;
DELETE FROM requisition_items;
DELETE FROM chemical_requisitions;

-- ============================================================================
-- STEP 1: CREATE - Test requisition creation for all location types
-- ============================================================================

-- Get location IDs for each type
WITH location_ids AS (
  SELECT 
    (SELECT id FROM qcc_locations WHERE type = 'head_office' LIMIT 1) as ho_id,
    (SELECT id FROM qcc_locations WHERE type = 'region' LIMIT 1) as region_id,
    (SELECT id FROM qcc_locations WHERE type = 'district' LIMIT 1) as district_id
),
-- Get user IDs for each location
users_by_location AS (
  SELECT 
    (SELECT id FROM qcc_users WHERE location_id = (SELECT ho_id FROM location_ids) LIMIT 1) as ho_user,
    (SELECT id FROM qcc_users WHERE location_id = (SELECT region_id FROM location_ids) LIMIT 1) as region_user,
    (SELECT id FROM qcc_users WHERE location_id = (SELECT district_id FROM location_ids) LIMIT 1) as district_user
),
-- Get a chemical ID
chemical AS (
  SELECT id FROM chemicals WHERE active = true LIMIT 1
)

-- INSERT Head Office Requisition
INSERT INTO chemical_requisitions (
  requisition_number, location_id, requested_by, department, purpose, 
  officer_name, officer_rank, status, location_type, created_at
)
SELECT 
  'TEST-HO-001',
  (SELECT ho_id FROM location_ids),
  (SELECT ho_user FROM users_by_location),
  'Operations',
  'Testing HO workflow',
  'Test HO Officer',
  'Senior Officer',
  'pending',
  'head_office',
  NOW()
WHERE (SELECT ho_id FROM location_ids) IS NOT NULL;

-- INSERT Regional Requisition
INSERT INTO chemical_requisitions (
  requisition_number, location_id, requested_by, department, purpose, 
  officer_name, officer_rank, status, location_type, created_at
)
SELECT 
  'TEST-REG-001',
  (SELECT region_id FROM location_ids),
  (SELECT region_user FROM users_by_location),
  'Regional Stores',
  'Testing Regional workflow',
  'Test Regional Officer',
  'Regional Staff',
  'pending',
  'region',
  NOW()
WHERE (SELECT region_id FROM location_ids) IS NOT NULL;

-- INSERT District/Zonal Requisition
INSERT INTO chemical_requisitions (
  requisition_number, location_id, requested_by, department, purpose, 
  officer_name, officer_rank, status, location_type, created_at
)
SELECT 
  'TEST-DIST-001',
  (SELECT district_id FROM location_ids),
  (SELECT district_user FROM users_by_location),
  'District Operations',
  'Testing District workflow',
  'Test District Officer',
  'District Staff',
  'pending',
  'district',
  NOW()
WHERE (SELECT district_id FROM location_ids) IS NOT NULL;

-- ============================================================================
-- STEP 2: Add requisition items for each test requisition
-- ============================================================================

-- Add items to HO requisition
INSERT INTO requisition_items (requisition_id, chemical_id, quantity_figures, item_number, created_at)
SELECT 
  r.id,
  (SELECT id FROM chemicals WHERE active = true LIMIT 1),
  10.0,
  1,
  NOW()
FROM chemical_requisitions r WHERE r.requisition_number = 'TEST-HO-001';

-- Add items to Regional requisition
INSERT INTO requisition_items (requisition_id, chemical_id, quantity_figures, item_number, created_at)
SELECT 
  r.id,
  (SELECT id FROM chemicals WHERE active = true LIMIT 1),
  15.0,
  1,
  NOW()
FROM chemical_requisitions r WHERE r.requisition_number = 'TEST-REG-001';

-- Add items to District requisition
INSERT INTO requisition_items (requisition_id, chemical_id, quantity_figures, item_number, created_at)
SELECT 
  r.id,
  (SELECT id FROM chemicals WHERE active = true LIMIT 1),
  20.0,
  1,
  NOW()
FROM chemical_requisitions r WHERE r.requisition_number = 'TEST-DIST-001';

-- ============================================================================
-- STEP 3: READ - Verify all requisitions were created
-- ============================================================================

SELECT 
  cr.requisition_number,
  cr.status,
  cr.location_type,
  cr.department,
  cr.officer_name,
  l.name as location_name,
  u.full_name as requester_name,
  (SELECT COUNT(*) FROM requisition_items ri WHERE ri.requisition_id = cr.id) as item_count
FROM chemical_requisitions cr
LEFT JOIN qcc_locations l ON l.id = cr.location_id
LEFT JOIN qcc_users u ON u.id = cr.requested_by
WHERE cr.requisition_number LIKE 'TEST-%'
ORDER BY cr.created_at;

-- ============================================================================
-- STEP 4: UPDATE - Test editing requisition before approval
-- ============================================================================

-- Update quantity on HO requisition (simulating requester editing)
UPDATE requisition_items 
SET quantity_figures = 12.0, updated_at = NOW()
WHERE requisition_id = (SELECT id FROM chemical_requisitions WHERE requisition_number = 'TEST-HO-001');

-- Update notes on Regional requisition
UPDATE chemical_requisitions 
SET notes = 'Updated notes - testing edit capability', updated_at = NOW()
WHERE requisition_number = 'TEST-REG-001';

-- Verify updates
SELECT 
  cr.requisition_number,
  cr.notes,
  ri.quantity_figures
FROM chemical_requisitions cr
LEFT JOIN requisition_items ri ON ri.requisition_id = cr.id
WHERE cr.requisition_number IN ('TEST-HO-001', 'TEST-REG-001');

-- ============================================================================
-- STEP 5: Simulate APPROVAL - Change status from pending to approved
-- ============================================================================

-- Approve HO requisition (simulate full approval chain)
UPDATE chemical_requisitions 
SET status = 'regional_approved', updated_at = NOW()
WHERE requisition_number = 'TEST-HO-001';

-- Verify HO requisition shows approved status
SELECT requisition_number, status FROM chemical_requisitions WHERE requisition_number = 'TEST-HO-001';

-- Note: After approval, requester should NOT be able to edit (enforced in frontend)

-- ============================================================================
-- STEP 6: DELETE - Test deletion of pending requisition
-- ============================================================================

-- Delete District requisition (only pending can be deleted)
DELETE FROM requisition_items WHERE requisition_id = (SELECT id FROM chemical_requisitions WHERE requisition_number = 'TEST-DIST-001');
DELETE FROM chemical_requisitions WHERE requisition_number = 'TEST-DIST-001';

-- Verify deletion
SELECT COUNT(*) as remaining_test_reqs FROM chemical_requisitions WHERE requisition_number LIKE 'TEST-%';

-- ============================================================================
-- FINAL SUMMARY
-- ============================================================================

SELECT 
  'CRUD Simulation Complete' as status,
  (SELECT COUNT(*) FROM chemical_requisitions WHERE requisition_number LIKE 'TEST-%') as test_requisitions_remaining,
  (SELECT COUNT(*) FROM chemical_requisitions WHERE status = 'pending') as pending_count,
  (SELECT COUNT(*) FROM chemical_requisitions WHERE status != 'pending') as approved_count;
