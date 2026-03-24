-- Add Research Lab Staff role and chemical tracking tables
-- This enables research lab staff to track chemical usage with supervisor approval

-- 1. Add Research Lab Staff user role (if it doesn't exist)
INSERT INTO user_roles (name, description, permissions)
VALUES (
  'Research Lab Staff',
  'Staff members at the research laboratory who use chemicals for lab tasks',
  jsonb_build_object(
    'chemicals', jsonb_build_object(
      'create', false,
      'read', true,
      'update', false,
      'delete', false
    ),
    'chemical_allocations', jsonb_build_object(
      'create', false,
      'read', true,
      'update', false,
      'delete', false
    ),
    'chemical_usage_logs', jsonb_build_object(
      'create', true,
      'read', true,
      'update', false,
      'delete', false
    ),
    'chemical_usage_approvals', jsonb_build_object(
      'create', false,
      'read', true,
      'update', false,
      'delete', false
    )
  )
)
ON CONFLICT (name) DO NOTHING;

-- 2. Create chemical_allocations_research table
-- Tracks chemicals allocated to research lab staff from central stores
CREATE TABLE IF NOT EXISTS chemical_allocations_research (
  id BIGSERIAL PRIMARY KEY,
  chemical_id BIGINT NOT NULL REFERENCES chemicals(id),
  allocated_to_user_id BIGINT NOT NULL REFERENCES qcc_users(id),
  allocated_by_user_id BIGINT NOT NULL REFERENCES qcc_users(id),
  quantity_allocated DECIMAL(10, 2) NOT NULL,
  quantity_remaining DECIMAL(10, 2) NOT NULL,
  measurement_unit VARCHAR(50) NOT NULL,
  allocation_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  allocated_for_purpose TEXT,
  supervisor_id BIGINT REFERENCES qcc_users(id),
  expected_completion_date DATE,
  status VARCHAR(50) DEFAULT 'active', -- active, completed, expired
  is_deactivated BOOLEAN DEFAULT false,
  deactivated_at TIMESTAMP WITH TIME ZONE,
  deactivation_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Create chemical_usage_log table
-- Detailed log of chemical usage by research staff
CREATE TABLE IF NOT EXISTS chemical_usage_log (
  id BIGSERIAL PRIMARY KEY,
  chemical_allocation_id BIGINT NOT NULL REFERENCES chemical_allocations_research(id),
  used_by_user_id BIGINT NOT NULL REFERENCES qcc_users(id),
  quantity_used DECIMAL(10, 2) NOT NULL,
  usage_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  usage_purpose TEXT NOT NULL,
  experiment_id VARCHAR(100),
  project_name TEXT,
  supervisor_id BIGINT NOT NULL REFERENCES qcc_users(id),
  approval_status VARCHAR(50) DEFAULT 'pending', -- pending, approved, rejected
  approval_notes TEXT,
  approved_by_user_id BIGINT REFERENCES qcc_users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Create chemical_usage_approvals table
-- For supervisors to approve/review usage logs
CREATE TABLE IF NOT EXISTS chemical_usage_approvals (
  id BIGSERIAL PRIMARY KEY,
  usage_log_id BIGINT NOT NULL REFERENCES chemical_usage_log(id) UNIQUE,
  supervisor_id BIGINT NOT NULL REFERENCES qcc_users(id),
  status VARCHAR(50) DEFAULT 'pending', -- pending, approved, rejected
  approval_date TIMESTAMP WITH TIME ZONE,
  approval_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Create soft delete columns if they don't exist
ALTER TABLE chemical_allocations_research
ADD COLUMN IF NOT EXISTS is_deactivated BOOLEAN DEFAULT false;

ALTER TABLE chemical_allocations_research
ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE chemical_allocations_research
ADD COLUMN IF NOT EXISTS deactivation_reason TEXT;

-- 6. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_chemical_allocations_research_user_id ON chemical_allocations_research(allocated_to_user_id);
CREATE INDEX IF NOT EXISTS idx_chemical_allocations_research_chemical_id ON chemical_allocations_research(chemical_id);
CREATE INDEX IF NOT EXISTS idx_chemical_allocations_research_supervisor_id ON chemical_allocations_research(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_chemical_allocations_research_status ON chemical_allocations_research(status);

CREATE INDEX IF NOT EXISTS idx_chemical_usage_log_user_id ON chemical_usage_log(used_by_user_id);
CREATE INDEX IF NOT EXISTS idx_chemical_usage_log_allocation_id ON chemical_usage_log(chemical_allocation_id);
CREATE INDEX IF NOT EXISTS idx_chemical_usage_log_supervisor_id ON chemical_usage_log(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_chemical_usage_log_approval_status ON chemical_usage_log(approval_status);

CREATE INDEX IF NOT EXISTS idx_chemical_usage_approvals_supervisor_id ON chemical_usage_approvals(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_chemical_usage_approvals_status ON chemical_usage_approvals(status);
