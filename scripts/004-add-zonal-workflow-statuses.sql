-- Migration: Add New Workflow Statuses for Zonal Structure
-- New statuses: pending_zonal, pending_ho_executive, pending_ho_account

-- 1. Add zonal approval fields to chemical_requisitions
ALTER TABLE chemical_requisitions 
ADD COLUMN IF NOT EXISTS zonal_officer_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS zonal_officer_approval TEXT,
ADD COLUMN IF NOT EXISTS zonal_officer_remarks TEXT,
ADD COLUMN IF NOT EXISTS zonal_officer_approved_at TIMESTAMPTZ;

-- 2. Add zonal approval fields to request_and_approval_workflow
ALTER TABLE request_and_approval_workflow
ADD COLUMN IF NOT EXISTS zonal_officer_id INTEGER,
ADD COLUMN IF NOT EXISTS zonal_officer_approval VARCHAR(50),
ADD COLUMN IF NOT EXISTS zonal_officer_notes TEXT,
ADD COLUMN IF NOT EXISTS zonal_officer_approved_at TIMESTAMP;

-- 3. Add zonal approval fields to stock_transfer_requests
ALTER TABLE stock_transfer_requests
ADD COLUMN IF NOT EXISTS zonal_officer_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS zonal_officer_approval VARCHAR(50),
ADD COLUMN IF NOT EXISTS zonal_officer_remarks TEXT,
ADD COLUMN IF NOT EXISTS zonal_officer_approved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS destination_zonal_officer_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS destination_zonal_approval VARCHAR(50),
ADD COLUMN IF NOT EXISTS destination_zonal_remarks TEXT,
ADD COLUMN IF NOT EXISTS destination_zonal_approved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS transfer_type VARCHAR(50) DEFAULT 'intra_zone';

-- 4. Add zone_id to goods_return_requests for tracking
ALTER TABLE goods_return_requests
ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES zones(id),
ADD COLUMN IF NOT EXISTS zonal_officer_id INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS zonal_officer_approval VARCHAR(50),
ADD COLUMN IF NOT EXISTS zonal_officer_remarks TEXT,
ADD COLUMN IF NOT EXISTS zonal_officer_approved_at TIMESTAMPTZ;

-- 5. Create indexes for new columns
CREATE INDEX IF NOT EXISTS idx_requisitions_zonal_officer ON chemical_requisitions(zonal_officer_id);
CREATE INDEX IF NOT EXISTS idx_transfers_zonal_officer ON stock_transfer_requests(zonal_officer_id);
CREATE INDEX IF NOT EXISTS idx_returns_zonal_officer ON goods_return_requests(zonal_officer_id);

-- Summary: This migration adds zonal approval fields to all workflow tables.
-- chemical_requisitions, request_and_approval_workflow, stock_transfer_requests,
-- and goods_return_requests now support zonal officer approval step.
