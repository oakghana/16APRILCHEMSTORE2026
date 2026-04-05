-- Clear all chemical requisitions and related data
-- This script deletes in the correct order to respect foreign key constraints

-- Step 1: Delete from store_issue_vouchers_new (references chemical_requisitions)
DELETE FROM public.store_issue_vouchers_new WHERE requisition_id IS NOT NULL;

-- Step 2: Delete all requisition items (child records)
DELETE FROM public.requisition_items;

-- Step 3: Delete all chemical requisitions (parent records)
DELETE FROM public.chemical_requisitions;

-- Step 4: Verify deletion
SELECT COUNT(*) as remaining_requisitions FROM public.chemical_requisitions;
SELECT COUNT(*) as remaining_items FROM public.requisition_items;
SELECT COUNT(*) as remaining_vouchers FROM public.store_issue_vouchers_new WHERE requisition_id IS NOT NULL;

-- Success message
SELECT 'All chemical requisitions, items, and related vouchers have been deleted successfully. Ready for fresh start.' as message;
