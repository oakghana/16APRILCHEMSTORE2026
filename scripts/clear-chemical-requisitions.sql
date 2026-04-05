-- Clear all chemical requisition data to start fresh
-- This script deletes all data from chemical requisition tables

-- Step 1: Delete all requisition items (child records)
DELETE FROM public.requisition_items;

-- Step 2: Delete all chemical requisitions (parent records)
DELETE FROM public.chemical_requisitions;

-- Step 3: Verify deletion
SELECT COUNT(*) as remaining_requisitions FROM public.chemical_requisitions;
SELECT COUNT(*) as remaining_items FROM public.requisition_items;

-- Success message
SELECT 'All chemical requisitions and items have been deleted successfully. Ready for fresh start.' as message;
