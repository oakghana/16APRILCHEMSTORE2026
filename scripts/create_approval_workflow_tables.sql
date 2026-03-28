-- Create chemical_requests table for multi-level approval workflow
CREATE TABLE IF NOT EXISTS public.chemical_requests (
  id BIGSERIAL PRIMARY KEY,
  requester_id BIGINT NOT NULL REFERENCES qcc_users(id) ON DELETE CASCADE,
  requester_role VARCHAR(255) NOT NULL,
  requester_location_id BIGINT NOT NULL REFERENCES qcc_locations(id) ON DELETE CASCADE,
  chemical_id BIGINT NOT NULL REFERENCES chemicals(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending_rm', -- pending_rm, pending_ho, approved, rejected
  request_type VARCHAR(50) NOT NULL, -- 'district' or 'regional'
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_status CHECK (status IN ('pending_rm', 'pending_ho', 'approved', 'rejected')),
  CONSTRAINT valid_request_type CHECK (request_type IN ('district', 'regional'))
);

CREATE INDEX IF NOT EXISTS idx_chemical_requests_requester ON public.chemical_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_chemical_requests_status ON public.chemical_requests(status);
CREATE INDEX IF NOT EXISTS idx_chemical_requests_location ON public.chemical_requests(requester_location_id);
CREATE INDEX IF NOT EXISTS idx_chemical_requests_created ON public.chemical_requests(created_at);

-- Enable RLS on chemical_requests
ALTER TABLE public.chemical_requests ENABLE ROW LEVEL SECURITY;

-- RLS policy: Users can create requests
DROP POLICY IF EXISTS "Users can create requests" ON public.chemical_requests;
CREATE POLICY "Users can create requests" ON public.chemical_requests
  FOR INSERT WITH CHECK (auth.role() = 'service_role');

-- RLS policy: Users can view their own requests
DROP POLICY IF EXISTS "Users can view own requests" ON public.chemical_requests;
CREATE POLICY "Users can view own requests" ON public.chemical_requests
  FOR SELECT USING (
    auth.role() = 'service_role' OR
    EXISTS (
      SELECT 1 FROM qcc_users qu 
      WHERE qu.role_id IN (
        SELECT id FROM user_roles WHERE name IN ('Head Office Authority', 'Regional Manager', 'Officer in Charge')
      )
    )
  );

-- RLS policy: Approvers can update requests
DROP POLICY IF EXISTS "Approvers can update requests" ON public.chemical_requests;
CREATE POLICY "Approvers can update requests" ON public.chemical_requests
  FOR UPDATE USING (
    auth.role() = 'service_role' OR
    EXISTS (
      SELECT 1 FROM qcc_users qu 
      WHERE qu.role_id IN (
        SELECT id FROM user_roles WHERE name IN ('Head Office Authority', 'Regional Manager', 'Officer in Charge')
      )
    )
  );

-- Create approval_logs table
CREATE TABLE IF NOT EXISTS public.approval_logs (
  id BIGSERIAL PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES public.chemical_requests(id) ON DELETE CASCADE,
  approved_by BIGINT NOT NULL REFERENCES qcc_users(id) ON DELETE CASCADE,
  approver_role VARCHAR(255) NOT NULL,
  decision VARCHAR(50) NOT NULL, -- 'approved', 'rejected', 'pending'
  comments TEXT,
  timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_decision CHECK (decision IN ('approved', 'rejected', 'pending'))
);

CREATE INDEX IF NOT EXISTS idx_approval_logs_request ON public.approval_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_approval_logs_approver ON public.approval_logs(approved_by);
CREATE INDEX IF NOT EXISTS idx_approval_logs_timestamp ON public.approval_logs(timestamp);

-- Enable RLS on approval_logs
ALTER TABLE public.approval_logs ENABLE ROW LEVEL SECURITY;

-- RLS policy: Users can view approval logs for their requests
DROP POLICY IF EXISTS "View own approval logs" ON public.approval_logs;
CREATE POLICY "View own approval logs" ON public.approval_logs
  FOR SELECT USING (
    auth.role() = 'service_role' OR
    EXISTS (
      SELECT 1 FROM public.chemical_requests cr 
      WHERE cr.id = request_id
    ) OR
    EXISTS (
      SELECT 1 FROM qcc_users qu 
      WHERE qu.role_id IN (
        SELECT id FROM user_roles WHERE name IN ('Head Office Authority', 'Regional Manager', 'Officer in Charge')
      )
    )
  );
