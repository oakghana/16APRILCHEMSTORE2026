-- Add multi-approver columns to chemical_requisitions for three-approval workflow
-- HOD, Executive, and Accounts Head must all approve before requisition is marked as "Approved"

-- Add approval status columns if they don't exist
ALTER TABLE chemical_requisitions
ADD COLUMN IF NOT EXISTS hod_approval VARCHAR DEFAULT 'pending' CHECK (hod_approval IN ('pending', 'approved', 'rejected')),
ADD COLUMN IF NOT EXISTS hod_id INTEGER,
ADD COLUMN IF NOT EXISTS hod_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS hod_remarks TEXT,

ADD COLUMN IF NOT EXISTS executive_approval VARCHAR DEFAULT 'pending' CHECK (executive_approval IN ('pending', 'approved', 'rejected')),
ADD COLUMN IF NOT EXISTS executive_id INTEGER,
ADD COLUMN IF NOT EXISTS executive_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS executive_remarks TEXT,

ADD COLUMN IF NOT EXISTS account_head_approval VARCHAR DEFAULT 'pending' CHECK (account_head_approval IN ('pending', 'approved', 'rejected')),
ADD COLUMN IF NOT EXISTS account_head_id INTEGER,
ADD COLUMN IF NOT EXISTS account_head_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS account_head_remarks TEXT;

-- Add indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_requisitions_hod_approval ON chemical_requisitions(hod_approval);
CREATE INDEX IF NOT EXISTS idx_requisitions_executive_approval ON chemical_requisitions(executive_approval);
CREATE INDEX IF NOT EXISTS idx_requisitions_account_head_approval ON chemical_requisitions(account_head_approval);
CREATE INDEX IF NOT EXISTS idx_requisitions_status ON chemical_requisitions(status);

-- Update status constraint to include new statuses (drop and recreate)
BEGIN;

ALTER TABLE chemical_requisitions
DROP CONSTRAINT IF EXISTS chemical_requisitions_status_check;

ALTER TABLE chemical_requisitions
ADD CONSTRAINT chemical_requisitions_status_check CHECK (
  status IN (
    'pending', 'approved', 'rejected', 'issued', 'cancelled', 'completed',
    'multi_approval_pending', 'hod_approved', 'ho_approved', 'account_approved',
    'district_approved', 'zonal_approved', 'regional_approved'
  )
);

COMMIT;

-- Create view for requisitions awaiting specific approvals
CREATE OR REPLACE VIEW requisitions_awaiting_hod_approval AS
SELECT * FROM chemical_requisitions
WHERE hod_approval = 'pending' AND status NOT IN ('issued', 'rejected', 'cancelled');

CREATE OR REPLACE VIEW requisitions_awaiting_executive_approval AS
SELECT * FROM chemical_requisitions
WHERE executive_approval = 'pending' AND hod_approval = 'approved' AND status NOT IN ('issued', 'rejected', 'cancelled');

CREATE OR REPLACE VIEW requisitions_awaiting_accounts_approval AS
SELECT * FROM chemical_requisitions
WHERE account_head_approval = 'pending' AND hod_approval = 'approved' AND executive_approval = 'approved' AND status NOT IN ('issued', 'rejected', 'cancelled');

-- Create view for fully approved requisitions ready for issuance
CREATE OR REPLACE VIEW requisitions_fully_approved AS
SELECT * FROM chemical_requisitions
WHERE hod_approval = 'approved' AND executive_approval = 'approved' AND account_head_approval = 'approved'
AND status = 'approved';

