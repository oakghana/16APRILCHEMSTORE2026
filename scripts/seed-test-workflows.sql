-- Test Data: Simulate All Approval Workflows
-- This script creates test requisitions in different approval stages to verify workflow integrity

-- First, let's get some test user IDs and location IDs
-- Assuming we have existing users and locations; adjust IDs as needed

-- ============================================================================
-- 1. HO NON-ACCOUNTS DEPARTMENT REQUISITION (needs HOD approval)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  head_office_executive_approval, executive_id, executive_approved_at,
  head_office_account_head_approval, account_head_id, account_head_approved_at
) VALUES (
  'HO-TEST-001', 1, 1, 'Non-Accounts Dept', 'Testing approval workflow',
  'Submitted', NOW(), NOW(),
  NULL, NULL, NULL,
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 2. HO ACCOUNTS DEPARTMENT REQUISITION (skips HOD, goes to Executive)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  head_office_executive_approval, executive_id, executive_approved_at,
  head_office_account_head_approval, account_head_id, account_head_approved_at
) VALUES (
  'HO-TEST-002', 1, 1, 'Accounts Dept', 'Testing accounts dept flow',
  'Submitted', NOW(), NOW(),
  NULL, NULL, NULL,
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 3. REGIONAL REQUISITION (RM → RSK approval chain)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  regional_manager_approval, regional_manager_id, regional_manager_approved_at,
  regional_store_keeper_approval, regional_store_keeper_id, regional_store_keeper_approved_at
) VALUES (
  'REG-TEST-001', 2, 2, 'Regional Office', 'Regional stock request',
  'Submitted', NOW(), NOW(),
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 4. DISTRICT REQUISITION (DO → DSK approval chain)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  district_officer_approval, district_officer_id, district_officer_approved_at,
  district_store_keeper_approval, district_store_keeper_id, district_store_keeper_approved_at
) VALUES (
  'DIST-TEST-001', 3, 3, 'District Office', 'District level request',
  'Submitted', NOW(), NOW(),
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 5. DELAYED HOD APPROVAL (>6 hours old - should trigger bottleneck)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  head_office_executive_approval, executive_id, executive_approved_at
) VALUES (
  'HO-TEST-DELAYED-001', 1, 1, 'Sciences Dept', 'Delayed for 8 hours',
  'Submitted', NOW() - INTERVAL '8 hours', NOW() - INTERVAL '8 hours',
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 6. PARTIALLY APPROVED (HOD approved, awaiting Executive)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  head_office_executive_approval, executive_id, executive_approved_at,
  head_office_account_head_approval, account_head_id, account_head_approved_at
) VALUES (
  'HO-TEST-PARTIAL-001', 1, 1, 'Operations Dept', 'HOD approved awaiting exec',
  'Submitted', NOW() - INTERVAL '4 hours', NOW() - INTERVAL '3 hours',
  'approved', 1, NOW() - INTERVAL '3 hours',
  NULL, NULL, NULL,
  NULL, NULL, NULL
);

-- ============================================================================
-- 7. FULL APPROVAL CHAIN (all approved, ready for issuance)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  head_office_executive_approval, executive_id, executive_approved_at,
  head_office_account_head_approval, account_head_id, account_head_approved_at
) VALUES (
  'HO-TEST-APPROVED-001', 1, 1, 'Testing Dept', 'Full approval complete',
  'Approved', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour',
  'approved', 1, NOW() - INTERVAL '1 hour' - INTERVAL '30 minutes',
  'approved', 2, NOW() - INTERVAL '1 hour' - INTERVAL '15 minutes',
  'approved', 3, NOW() - INTERVAL '1 hour'
);

-- ============================================================================
-- 8. REJECTED AT HOD (should show rejection status)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  hod_approval, hod_id, hod_approved_at,
  hod_remarks
) VALUES (
  'HO-TEST-REJECTED-001', 1, 1, 'Rejected Dept', 'Rejected at HOD stage',
  'Rejected', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour',
  'rejected', 1, NOW() - INTERVAL '50 minutes',
  'Insufficient stock levels for this request'
);

-- ============================================================================
-- 9. REGIONAL RM-APPROVED, AWAITING RSK (bottleneck at RSK)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  regional_manager_approval, regional_manager_id, regional_manager_approved_at,
  regional_store_keeper_approval, regional_store_keeper_id, regional_store_keeper_approved_at
) VALUES (
  'REG-TEST-PARTIAL-001', 2, 2, 'Regional Office', 'RM approved, RSK pending',
  'Submitted', NOW() - INTERVAL '7 hours', NOW() - INTERVAL '2 hours',
  'approved', 2, NOW() - INTERVAL '2 hours',
  NULL, NULL, NULL
);

-- ============================================================================
-- 10. DISTRICT DO-APPROVED, AWAITING DSK (bottleneck at DSK)
-- ============================================================================
INSERT INTO chemical_requisitions (
  requisition_number, requested_by, location_id, department, purpose,
  status, created_at, updated_at,
  district_officer_approval, district_officer_id, district_officer_approved_at,
  district_store_keeper_approval, district_store_keeper_id, district_store_keeper_approved_at
) VALUES (
  'DIST-TEST-PARTIAL-001', 3, 3, 'District Office', 'DO approved, DSK pending',
  'Submitted', NOW() - INTERVAL '9 hours', NOW() - INTERVAL '4 hours',
  'approved', 3, NOW() - INTERVAL '4 hours',
  NULL, NULL, NULL
);

-- ============================================================================
-- INSERT REQUISITION ITEMS FOR TEST REQUISITIONS
-- ============================================================================

-- Items for HO-TEST-001
INSERT INTO requisition_items (requisition_id, chemical_id, item_number, description, quantity_figures, quantity_words, stock_on_hand) 
SELECT id, 1, 1, 'Sodium Chloride', 50, 'Fifty', 100 FROM chemical_requisitions WHERE requisition_number = 'HO-TEST-001';

INSERT INTO requisition_items (requisition_id, chemical_id, item_number, description, quantity_figures, quantity_words, stock_on_hand)
SELECT id, 2, 2, 'Calcium Carbonate', 30, 'Thirty', 45 FROM chemical_requisitions WHERE requisition_number = 'HO-TEST-001';

-- Items for REG-TEST-PARTIAL-001 (bottleneck scenario)
INSERT INTO requisition_items (requisition_id, chemical_id, item_number, description, quantity_figures, quantity_words, stock_on_hand)
SELECT id, 3, 1, 'Potassium Chloride', 100, 'One Hundred', 200 FROM chemical_requisitions WHERE requisition_number = 'REG-TEST-PARTIAL-001';

-- Items for DIST-TEST-PARTIAL-001 (bottleneck scenario)
INSERT INTO requisition_items (requisition_id, chemical_id, item_number, description, quantity_figures, quantity_words, stock_on_hand)
SELECT id, 4, 1, 'Magnesium Sulfate', 75, 'Seventy Five', 150 FROM chemical_requisitions WHERE requisition_number = 'DIST-TEST-PARTIAL-001';

-- ============================================================================
-- VERIFICATION QUERIES (run these to verify test data)
-- ============================================================================
-- SELECT COUNT(*) as total_test_requisitions FROM chemical_requisitions WHERE requisition_number LIKE '%TEST%';
-- SELECT requisition_number, status, hod_approval, head_office_executive_approval, account_head_id FROM chemical_requisitions WHERE requisition_number LIKE 'HO-TEST%' ORDER BY created_at DESC;
-- SELECT requisition_number, status, regional_manager_approval, regional_store_keeper_approval FROM chemical_requisitions WHERE requisition_number LIKE 'REG-TEST%' ORDER BY created_at DESC;
-- SELECT requisition_number, status, district_officer_approval, district_store_keeper_approval FROM chemical_requisitions WHERE requisition_number LIKE 'DIST-TEST%' ORDER BY created_at DESC;
