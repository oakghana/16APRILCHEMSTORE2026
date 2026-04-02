-- Reset Chemical Transactions Script
-- This script deletes all chemical transaction data while preserving:
-- - User accounts and roles
-- - Chemical master data (chemicals, units, categories)
-- - Locations, regions, zones, suppliers
-- - System configuration and settings

-- Disable foreign key checks temporarily
SET session_replication_role = replica;

-- Delete chemical transaction data
DELETE FROM chemical_requisitions;
DELETE FROM requisition_items;
DELETE FROM chemical_issuances;
DELETE FROM issuance_items;
DELETE FROM issuance_confirmations;
DELETE FROM chemical_receipts;
DELETE FROM chemical_usage;
DELETE FROM chemical_usage_log;
DELETE FROM chemical_usage_approvals;
DELETE FROM chemical_stock;
DELETE FROM chemical_batch_inspections;
DELETE FROM chemical_inspections;
DELETE FROM staff_issuances;
DELETE FROM staff_usage_records;
DELETE FROM material_returns;
DELETE FROM material_return_items;
DELETE FROM waybills;
DELETE FROM waybill_items;
DELETE FROM stock_transfer_requests;
DELETE FROM stock_restock_requests;
DELETE FROM inspection_requests;
DELETE FROM inspection_entries;
DELETE FROM inspection_batches;
DELETE FROM inspection_confirmations;
DELETE FROM inspection_reports;
DELETE FROM preparation_rates;
DELETE FROM goods_return_requests;
DELETE FROM goods_return_items;
DELETE FROM goods_return_approvals;
DELETE FROM goods_return_logs;
DELETE FROM store_receipt_vouchers;
DELETE FROM store_receipt_voucher_items;
DELETE FROM store_issue_vouchers_new;
DELETE FROM issuance_records;
DELETE FROM storekeeper_requests;
DELETE FROM approval_workflows;
DELETE FROM approval_queue;
DELETE FROM chemical_requests;
DELETE FROM authorization_requests;
DELETE FROM authorization_approvals;

-- Re-enable foreign key checks
SET session_replication_role = default;

-- Verify cleanup
SELECT 
  'chemical_requisitions' as table_name, COUNT(*) as remaining_rows FROM chemical_requisitions
UNION ALL
SELECT 'chemical_issuances', COUNT(*) FROM chemical_issuances
UNION ALL
SELECT 'chemical_receipts', COUNT(*) FROM chemical_receipts
UNION ALL
SELECT 'chemical_stock', COUNT(*) FROM chemical_stock
UNION ALL
SELECT 'waybills', COUNT(*) FROM waybills
UNION ALL
SELECT 'material_returns', COUNT(*) FROM material_returns
ORDER BY table_name;
