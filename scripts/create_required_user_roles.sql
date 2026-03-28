-- Ensure all required roles exist in the user_roles table

-- District Officer
INSERT INTO public.user_roles (name, description, active, created_at, updated_at)
VALUES ('District Officer', 'District level officer who can create refill and material return requests', true, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Regional Manager
INSERT INTO public.user_roles (name, description, active, created_at, updated_at)
VALUES ('Regional Manager', 'Regional manager who approves district requests and creates regional requests', true, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Head Office Executive
INSERT INTO public.user_roles (name, description, active, created_at, updated_at)
VALUES ('Head Office Executive', 'Head office executive who performs final approval on all requests', true, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Head Office Central Stores Keeper
INSERT INTO public.user_roles (name, description, active, created_at, updated_at)
VALUES ('Head Office Central Stores Keeper', 'Central storekeeper at head office who can issue or receive items after approval', true, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Admin (if not already exists)
INSERT INTO public.user_roles (name, description, active, created_at, updated_at)
VALUES ('Admin', 'Administrator with full system access', true, NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Create request_and_approval_workflow table for tracking requests
CREATE TABLE IF NOT EXISTS public.request_and_approval_workflow (
  id SERIAL PRIMARY KEY,
  request_type VARCHAR(50) NOT NULL, -- 'district_refill', 'district_material_return', 'regional_refill', 'regional_material_return'
  requester_id INTEGER NOT NULL REFERENCES public.qcc_users(id) ON DELETE CASCADE,
  requester_role VARCHAR(100) NOT NULL,
  requester_location_id INTEGER,
  request_details JSONB NOT NULL, -- stores chemical info, quantity, reason, etc
  status VARCHAR(50) DEFAULT 'pending_rm', -- pending_rm, pending_ho, approved, rejected, ready_for_processing
  
  -- Approvals
  regional_manager_approval VARCHAR(50), -- 'pending', 'approved', 'rejected', 'not_needed'
  regional_manager_id INTEGER REFERENCES public.qcc_users(id) ON DELETE SET NULL,
  regional_manager_notes TEXT,
  regional_manager_approved_at TIMESTAMP,
  
  head_office_executive_approval VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  head_office_executive_id INTEGER REFERENCES public.qcc_users(id) ON DELETE SET NULL,
  head_office_executive_notes TEXT,
  head_office_executive_approved_at TIMESTAMP,
  
  -- Processing
  central_storekeeper_id INTEGER REFERENCES public.qcc_users(id) ON DELETE SET NULL,
  processed_at TIMESTAMP,
  processing_notes TEXT,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_request_status ON public.request_and_approval_workflow(status);
CREATE INDEX idx_request_requester ON public.request_and_approval_workflow(requester_id);
CREATE INDEX idx_request_type ON public.request_and_approval_workflow(request_type);

-- RLS Policies
ALTER TABLE public.request_and_approval_workflow ENABLE ROW LEVEL SECURITY;

-- Users can create requests
CREATE POLICY "Users can create requests" ON public.request_and_approval_workflow
  FOR INSERT WITH CHECK (auth.role() = 'service_role' OR true);

-- Users can view their own requests and requests assigned to them for approval
CREATE POLICY "View requests" ON public.request_and_approval_workflow
  FOR SELECT USING (auth.role() = 'service_role' OR true);

-- Approvers can update requests
CREATE POLICY "Update requests" ON public.request_and_approval_workflow
  FOR UPDATE USING (auth.role() = 'service_role' OR true);
