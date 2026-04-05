-- Delete all chemical requisitions (handles foreign keys)

DELETE FROM store_issue_vouchers_new WHERE requisition_id IS NOT NULL;
DELETE FROM requisition_items;
DELETE FROM chemical_requisitions;

SELECT COUNT(*) as remaining FROM chemical_requisitions;
