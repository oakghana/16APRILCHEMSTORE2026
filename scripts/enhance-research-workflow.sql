-- Add research department tracking columns to preparation_rates table if they don't exist
ALTER TABLE public.preparation_rates
ADD COLUMN IF NOT EXISTS research_department_notes text,
ADD COLUMN IF NOT EXISTS scientific_validation boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS validation_date timestamp with time zone,
ADD COLUMN IF NOT EXISTS scientific_data jsonb,
ADD COLUMN IF NOT EXISTS report_generated_at timestamp with time zone;

-- Create index for efficient queries
CREATE INDEX IF NOT EXISTS idx_preparation_rates_chemical_id ON public.preparation_rates(chemical_id);
CREATE INDEX IF NOT EXISTS idx_preparation_rates_status ON public.preparation_rates(status);
CREATE INDEX IF NOT EXISTS idx_preparation_rates_created_at ON public.preparation_rates(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_preparation_rates_batch_number ON public.preparation_rates(batch_number);

-- Create view for executive research report
CREATE OR REPLACE VIEW preparation_rates_summary AS
SELECT
  pr.id,
  pr.batch_number,
  c.name as chemical_name,
  pr.preparation_rate,
  pr.rate_unit,
  pr.concentration_percentage,
  pr.dilution_ratio,
  pr.recommended_volume_per_hectare,
  pr.application_method,
  pr.research_notes,
  pr.remarks,
  pr.consultation_date,
  pr.storekeeper_confirmation,
  pr.status,
  qu.full_name as research_staff_name,
  qu.email as research_staff_email,
  pr.created_at,
  pr.updated_at,
  CASE 
    WHEN pr.status = 'approved' AND pr.storekeeper_confirmation = true THEN 'Fully Approved'
    WHEN pr.status = 'approved' AND pr.storekeeper_confirmation = false THEN 'Pending Storekeeper'
    WHEN pr.status = 'pending' THEN 'Pending Review'
    WHEN pr.status = 'rejected' THEN 'Rejected'
    ELSE 'Unknown'
  END as approval_status
FROM preparation_rates pr
LEFT JOIN chemicals c ON pr.chemical_id = c.id
LEFT JOIN qcc_users qu ON pr.provided_by_user_id = qu.id;

-- Create view for chemical rate trends
CREATE OR REPLACE VIEW chemical_rate_trends AS
SELECT
  pr.chemical_id,
  c.name as chemical_name,
  COUNT(*) as total_records,
  AVG(pr.preparation_rate)::numeric(10,4) as average_rate,
  MIN(pr.preparation_rate) as min_rate,
  MAX(pr.preparation_rate) as max_rate,
  STDDEV(pr.preparation_rate)::numeric(10,4) as rate_standard_deviation,
  MAX(pr.consultation_date) as last_rate_date,
  COUNT(CASE WHEN pr.storekeeper_confirmation = true THEN 1 END) as confirmed_count,
  ROUND(COUNT(CASE WHEN pr.storekeeper_confirmation = true THEN 1 END)::numeric / COUNT(*) * 100, 1) as confirmation_percentage
FROM preparation_rates pr
LEFT JOIN chemicals c ON pr.chemical_id = c.id
GROUP BY pr.chemical_id, c.name
ORDER BY total_records DESC;

-- Grant permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON public.preparation_rates TO authenticated;
GRANT SELECT ON public.preparation_rates_summary TO authenticated;
GRANT SELECT ON public.chemical_rate_trends TO authenticated;

COMMIT;
