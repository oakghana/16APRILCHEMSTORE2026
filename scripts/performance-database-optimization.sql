-- Performance Database Optimization Script
-- Add strategic indexes for common queries in CHEMSTORE

-- Chemical Stock Queries (High Priority)
CREATE INDEX IF NOT EXISTS idx_chemical_stock_chemical_location 
  ON chemical_stock(chemical_id, location_id) 
  WHERE current_stock > 0;

CREATE INDEX IF NOT EXISTS idx_chemical_stock_location 
  ON chemical_stock(location_id) 
  WHERE current_stock > 0;

-- Requisition Queries (High Priority)
CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_requested_by_status 
  ON chemical_requisitions(requested_by, status);

CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_status_created 
  ON chemical_requisitions(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_location_status 
  ON chemical_requisitions(location_id, status);

-- Requisition Items Queries
CREATE INDEX IF NOT EXISTS idx_requisition_items_requisition_chemical 
  ON requisition_items(requisition_id, chemical_id);

CREATE INDEX IF NOT EXISTS idx_requisition_items_chemical 
  ON requisition_items(chemical_id);

-- Inspection Queries (High Priority)
CREATE INDEX IF NOT EXISTS idx_inspection_requests_location_status 
  ON inspection_requests(location_id, status);

CREATE INDEX IF NOT EXISTS idx_inspection_requests_status_created 
  ON inspection_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_inspection_chemical 
  ON inspection_batches(inspection_id, chemical_id);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_chemical_location 
  ON inspection_batches(chemical_id, location_id) 
  WHERE is_locked = true;

-- Chemical Issuance Queries
CREATE INDEX IF NOT EXISTS idx_chemical_issuances_chemical_status 
  ON chemical_issuances(chemical_id, authorization_status);

CREATE INDEX IF NOT EXISTS idx_chemical_issuances_from_to_location 
  ON chemical_issuances(from_location_id, to_location_id);

-- Chemical Receipts Queries
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_chemical_location 
  ON chemical_receipts(chemical_id, location_id) 
  WHERE is_deactivated = false;

CREATE INDEX IF NOT EXISTS idx_chemical_receipts_supplier 
  ON chemical_receipts(supplier_id, receipt_date DESC);

-- Approval Queries
CREATE INDEX IF NOT EXISTS idx_approval_queue_approver_status 
  ON approval_queue(approver_id, status);

CREATE INDEX IF NOT EXISTS idx_approval_queue_requisition_status 
  ON approval_queue(requisition_id, status);

CREATE INDEX IF NOT EXISTS idx_authorization_requests_approver_status 
  ON authorization_requests(approver_id, status);

-- User Activity Queries
CREATE INDEX IF NOT EXISTS idx_qcc_users_location_role 
  ON qcc_users(location_id, role_id) 
  WHERE is_deactivated = false;

CREATE INDEX IF NOT EXISTS idx_qcc_users_email 
  ON qcc_users(email) 
  WHERE is_deactivated = false;

-- Stock Transfer Queries
CREATE INDEX IF NOT EXISTS idx_stock_transfer_requests_chemical_status 
  ON stock_transfer_requests(chemical_id, status);

-- Staff Issuance Queries
CREATE INDEX IF NOT EXISTS idx_staff_issuances_chemical_status 
  ON staff_issuances(chemical_id, status) 
  WHERE is_deactivated = false;

CREATE INDEX IF NOT EXISTS idx_staff_issuances_issued_to 
  ON staff_issuances(issued_to_staff_id, issue_date DESC) 
  WHERE is_deactivated = false;

-- Usage Logs Queries
CREATE INDEX IF NOT EXISTS idx_chemical_usage_log_approval_status 
  ON chemical_usage_log(approval_status, usage_date DESC);

CREATE INDEX IF NOT EXISTS idx_staff_usage_records_approval_date 
  ON staff_usage_records(approval_status, approval_timestamp DESC);

-- Tally Card Queries
CREATE INDEX IF NOT EXISTS idx_tally_cards_chemical_location 
  ON tally_cards(chemical_id, location_id) 
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_tally_entries_card 
  ON tally_entries(card_id, entry_date DESC);

-- Voucher Queries
CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_location_status 
  ON store_receipt_vouchers(location_id, status);

CREATE INDEX IF NOT EXISTS idx_store_issue_vouchers_requisition 
  ON store_issue_vouchers_new(requisition_id, created_at DESC);

-- Chemical Inspection Queries
CREATE INDEX IF NOT EXISTS idx_chemical_inspections_status_created 
  ON chemical_inspections(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chemical_inspections_chemical_location 
  ON chemical_inspections(chemical_id, location_id);

-- Goods Return Queries
CREATE INDEX IF NOT EXISTS idx_goods_return_requests_status_created 
  ON goods_return_requests(status, created_at DESC);

-- Batch Inspection Queries
CREATE INDEX IF NOT EXISTS idx_inspection_entries_batch 
  ON inspection_entries(batch_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_inspection_confirmations_inspection 
  ON inspection_confirmations(inspection_id, confirmed_at DESC);

-- Composite Indexes for Complex Queries
CREATE INDEX IF NOT EXISTS idx_requisitions_approval_workflow 
  ON chemical_requisitions(hod_id, status, hod_approved_at);

CREATE INDEX IF NOT EXISTS idx_issuance_authorization_flow 
  ON chemical_issuances(chemical_id, authorization_status, from_location_id);

-- Analyze tables after indexing for better query planning
ANALYZE chemical_stock;
ANALYZE chemical_requisitions;
ANALYZE requisition_items;
ANALYZE inspection_requests;
ANALYZE inspection_batches;
ANALYZE chemical_issuances;
ANALYZE approval_queue;
ANALYZE staff_issuances;
ANALYZE chemical_usage_log;
