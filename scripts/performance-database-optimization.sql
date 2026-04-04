-- Performance Optimization: Database Indexes
-- Add strategic indexes to improve query performance

-- Requisition indexes
CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_status_created 
ON chemical_requisitions(status, created_at DESC)
WHERE status != 'cancelled';

CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_requested_by 
ON chemical_requisitions(requested_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_location_id 
ON chemical_requisitions(location_id);

-- Requisition items indexes
CREATE INDEX IF NOT EXISTS idx_requisition_items_requisition_id_chemical 
ON requisition_items(requisition_id, chemical_id);

-- Chemical stock indexes
CREATE INDEX IF NOT EXISTS idx_chemical_stock_location_current_stock 
ON chemical_stock(location_id, current_stock)
WHERE current_stock > 0;

CREATE INDEX IF NOT EXISTS idx_chemical_stock_chemical_location 
ON chemical_stock(chemical_id, location_id);

-- Inspection indexes
CREATE INDEX IF NOT EXISTS idx_inspection_requests_status_created 
ON inspection_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_locked_status 
ON inspection_batches(is_locked, inspection_id)
WHERE is_locked = true;

CREATE INDEX IF NOT EXISTS idx_inspection_batches_chemical_location 
ON inspection_batches(chemical_id, location_id);

-- Transfers indexes
CREATE INDEX IF NOT EXISTS idx_chemical_transfers_status_created 
ON chemical_transfers(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chemical_transfers_from_location 
ON chemical_transfers(from_location_id);

CREATE INDEX IF NOT EXISTS idx_chemical_transfers_to_location 
ON chemical_transfers(to_location_id);

-- Issuance indexes
CREATE INDEX IF NOT EXISTS idx_staff_chemical_issuance_status_date 
ON staff_chemical_issuance(status, issuance_date DESC);

CREATE INDEX IF NOT EXISTS idx_staff_chemical_issuance_staff_location 
ON staff_chemical_issuance(staff_id, issuance_location_id);

-- User indexes
CREATE INDEX IF NOT EXISTS idx_users_role_active 
ON users(role, is_active)
WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_users_department_active 
ON users(department_id, is_active)
WHERE is_active = true;

-- Approval queue indexes
CREATE INDEX IF NOT EXISTS idx_approval_queue_approver_status 
ON approval_queue(approver_id, status)
WHERE status IN ('pending', 'escalated');

CREATE INDEX IF NOT EXISTS idx_approval_queue_request_id_status 
ON approval_queue(approval_request_id, status);

-- Notification indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_date 
ON notifications(user_id, is_read, created_at DESC);

-- Tally card indexes
CREATE INDEX IF NOT EXISTS idx_tally_card_assignments_user_active 
ON tally_card_assignments(user_id, is_active)
WHERE is_active = true;

-- Soft delete indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_chemical_stock_deleted_at 
ON chemical_stock(deleted_at)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_deleted_at 
ON chemical_requisitions(deleted_at)
WHERE deleted_at IS NULL;

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_chemical_requisitions_user_status_date 
ON chemical_requisitions(requested_by, status, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_inspection_requests_status_date_location 
ON inspection_requests(status, created_at DESC, location_id);

-- Analyze tables to update statistics
ANALYZE chemical_requisitions;
ANALYZE requisition_items;
ANALYZE chemical_stock;
ANALYZE inspection_requests;
ANALYZE inspection_batches;
ANALYZE chemical_transfers;
ANALYZE staff_chemical_issuance;
ANALYZE users;
ANALYZE approval_queue;
ANALYZE notifications;
