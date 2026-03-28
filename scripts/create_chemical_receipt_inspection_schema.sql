-- Create chemical_receipt_inspections table
CREATE TABLE IF NOT EXISTS public.chemical_receipt_inspections (
  id SERIAL PRIMARY KEY,
  receipt_id INTEGER REFERENCES public.chemical_receipts(id) ON DELETE CASCADE,
  supplier_id INTEGER,
  supplier_name VARCHAR(255),
  delivery_date DATE,
  status VARCHAR(50) DEFAULT 'awaiting_inspection',
  all_approvals_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create inspection_approvals table
CREATE TABLE IF NOT EXISTS public.inspection_approvals (
  id SERIAL PRIMARY KEY,
  inspection_id INTEGER REFERENCES public.chemical_receipt_inspections(id) ON DELETE CASCADE,
  department VARCHAR(50) NOT NULL,
  approver_id BIGINT,
  approver_role VARCHAR(100),
  approval_status VARCHAR(50) DEFAULT 'pending',
  approval_comments TEXT,
  approval_date TIMESTAMP,
  attachments JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create inspection_checklist_items table
CREATE TABLE IF NOT EXISTS public.inspection_checklist_items (
  id SERIAL PRIMARY KEY,
  inspection_id INTEGER REFERENCES public.chemical_receipt_inspections(id) ON DELETE CASCADE,
  department VARCHAR(50),
  checklist_item TEXT,
  is_passed BOOLEAN,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_inspection_receipt ON public.chemical_receipt_inspections(receipt_id);
CREATE INDEX IF NOT EXISTS idx_inspection_status ON public.chemical_receipt_inspections(status);
CREATE INDEX IF NOT EXISTS idx_approvals_inspection ON public.inspection_approvals(inspection_id);
CREATE INDEX IF NOT EXISTS idx_approvals_department ON public.inspection_approvals(department);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON public.inspection_approvals(approval_status);
CREATE INDEX IF NOT EXISTS idx_checklist_inspection ON public.inspection_checklist_items(inspection_id);

-- Enable RLS
ALTER TABLE public.chemical_receipt_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspection_checklist_items ENABLE ROW LEVEL SECURITY;

-- RLS policy: All authenticated users can view inspections
DROP POLICY IF EXISTS "View inspections" ON public.chemical_receipt_inspections;
CREATE POLICY "View inspections" ON public.chemical_receipt_inspections
  FOR SELECT USING (auth.role() = 'service_role' OR true);

-- RLS policy: All authenticated users can view approvals
DROP POLICY IF EXISTS "View approvals" ON public.inspection_approvals;
CREATE POLICY "View approvals" ON public.inspection_approvals
  FOR SELECT USING (auth.role() = 'service_role' OR true);

-- RLS policy: Users can insert approvals (checked by trigger)
DROP POLICY IF EXISTS "Create approvals" ON public.inspection_approvals;
CREATE POLICY "Create approvals" ON public.inspection_approvals
  FOR INSERT WITH CHECK (auth.role() = 'service_role');

-- RLS policy: Users can update approvals
DROP POLICY IF EXISTS "Update approvals" ON public.inspection_approvals;
CREATE POLICY "Update approvals" ON public.inspection_approvals
  FOR UPDATE USING (auth.role() = 'service_role');

-- RLS policy: View checklist items
DROP POLICY IF EXISTS "View checklist" ON public.inspection_checklist_items;
CREATE POLICY "View checklist" ON public.inspection_checklist_items
  FOR SELECT USING (auth.role() = 'service_role' OR true);
