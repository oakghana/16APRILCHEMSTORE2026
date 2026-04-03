-- ============================================================================
-- CHEMICAL ISSUANCE & REQUISITION CLEANUP SCRIPT
-- ============================================================================
-- This script safely deletes all chemical issuance and requisition records
-- to start fresh with a clean database state.
--
-- IMPORTANT: This script respects foreign key relationships by deleting
-- in the correct order. Always backup your database before running this.
--
-- Execution order matters for foreign key constraints:
-- 1. Delete dependent records first (children)
-- 2. Then delete parent records
--
-- ============================================================================

BEGIN;

-- Track deletion counts
DO $$
DECLARE
  deleted_count INT;
BEGIN
  RAISE NOTICE '=== STARTING CHEMICAL DATA CLEANUP ===';
  
  -- ========================================================================
  -- STEP 1: Delete Issuance-Related Records (Dependent on issuances)
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 1: Deleting issuance-dependent records...';
  
  -- Delete from issuance_confirmations (depends on chemical_issuances)
  DELETE FROM public.issuance_confirmations;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % issuance confirmations', deleted_count;
  
  -- Delete from issuance_items (depends on issuance_records)
  DELETE FROM public.issuance_items;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % issuance items', deleted_count;
  
  -- Delete from inspection_approvals_new (depends on chemical_inspections)
  DELETE FROM public.inspection_approvals_new 
  WHERE inspection_id IN (SELECT id FROM public.chemical_inspections WHERE issuance_id IS NOT NULL);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % inspection approvals (issuance-related)', deleted_count;
  
  -- Delete from chemical_inspections (depends on chemical_issuances)
  DELETE FROM public.chemical_inspections WHERE issuance_id IS NOT NULL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % chemical inspections (issuance-related)', deleted_count;
  
  -- Delete from tally_entries (depends on chemical transactions)
  DELETE FROM public.tally_entries;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % tally entries', deleted_count;
  
  -- Delete from tally_cards
  DELETE FROM public.tally_cards;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % tally cards', deleted_count;
  
  -- ========================================================================
  -- STEP 2: Delete Chemical Issuance Records
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 2: Deleting chemical issuance records...';
  
  -- Delete from chemical_issuances
  DELETE FROM public.chemical_issuances;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % chemical issuance records', deleted_count;
  
  -- ========================================================================
  -- STEP 3: Delete Issuance Records & Store Issue Vouchers
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 3: Deleting issuance records & vouchers...';
  
  -- Delete from store_issue_vouchers_new
  DELETE FROM public.store_issue_vouchers_new;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % store issue vouchers', deleted_count;
  
  -- Delete from issuance_records
  DELETE FROM public.issuance_records;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % issuance records', deleted_count;
  
  -- ========================================================================
  -- STEP 4: Delete Requisition-Related Records (Dependent on requisitions)
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 4: Deleting requisition-dependent records...';
  
  -- Delete from requisition_items
  DELETE FROM public.requisition_items;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % requisition items', deleted_count;
  
  -- Delete from approval_queue (depends on requisitions)
  DELETE FROM public.approval_queue WHERE requisition_id IS NOT NULL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % approval queue entries (requisition-related)', deleted_count;
  
  -- Delete from approval_logs (depends on requisitions)
  DELETE FROM public.approval_logs WHERE request_id IN 
    (SELECT id FROM public.chemical_requisitions);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % approval logs (requisition-related)', deleted_count;
  
  -- ========================================================================
  -- STEP 5: Delete Chemical Requisitions
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 5: Deleting chemical requisition records...';
  
  -- Delete from chemical_requisitions
  DELETE FROM public.chemical_requisitions;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % chemical requisition records', deleted_count;
  
  -- ========================================================================
  -- STEP 6: Delete Approval Workflows (if any remain)
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 6: Deleting orphaned approval workflows...';
  
  -- Delete from approval_workflows with no associated requisition
  DELETE FROM public.approval_workflows WHERE requisition_id IS NULL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % orphaned approval workflows', deleted_count;
  
  -- ========================================================================
  -- STEP 7: Clean Up Related Transaction Logs
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE 'STEP 7: Cleaning up transaction logs...';
  
  -- Delete from transactions (issuance-related)
  DELETE FROM public.transactions WHERE type IN ('issuance', 'requisition');
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RAISE NOTICE '  ✓ Deleted % transaction records', deleted_count;
  
  -- ========================================================================
  -- FINAL SUMMARY
  -- ========================================================================
  RAISE NOTICE '';
  RAISE NOTICE '=== CLEANUP COMPLETE ===';
  RAISE NOTICE 'All chemical issuance and requisition records have been deleted.';
  RAISE NOTICE 'The system is ready for fresh testing/operations.';
  RAISE NOTICE '';
  
END $$;

-- Commit all changes
COMMIT;

-- ============================================================================
-- VERIFICATION QUERIES (run separately to verify cleanup)
-- ============================================================================
-- Run these queries to verify that the data has been cleaned up:
--
-- SELECT COUNT(*) as chemical_requisitions_count FROM chemical_requisitions;
-- SELECT COUNT(*) as chemical_issuances_count FROM chemical_issuances;
-- SELECT COUNT(*) as issuance_records_count FROM issuance_records;
-- SELECT COUNT(*) as issuance_confirmations_count FROM issuance_confirmations;
-- SELECT COUNT(*) as requisition_items_count FROM requisition_items;
-- SELECT COUNT(*) as issuance_items_count FROM issuance_items;
-- SELECT COUNT(*) as tally_cards_count FROM tally_cards;
-- SELECT COUNT(*) as tally_entries_count FROM tally_entries;
--
-- All counts should be 0 after successful cleanup.
-- ============================================================================
