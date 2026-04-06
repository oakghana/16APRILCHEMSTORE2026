-- Fix missing inspection_requests for orphaned inspection_batches
-- This script creates missing inspection_requests records from inspection_batches

BEGIN;

-- Get unique inspection IDs from inspection_batches
CREATE TEMP TABLE unique_inspections AS
SELECT DISTINCT inspection_id FROM inspection_batches WHERE inspection_id IS NOT NULL;

-- For each unique inspection_id, check if inspection_request exists
-- If not, create one with default values
INSERT INTO inspection_requests (
  id,
  request_number,
  status,
  created_at,
  location_id,
  initiated_by,
  scheduled_date,
  notes
)
SELECT 
  ui.inspection_id,
  'INS-' || TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') || '-' || 
    LPAD(ROW_NUMBER() OVER (ORDER BY ui.inspection_id)::text, 4, '0'),
  'pending',
  CURRENT_TIMESTAMP,
  COALESCE(ib.location_id, 1),
  1,
  CURRENT_DATE,
  'Recovered from inspection_batches'
FROM unique_inspections ui
LEFT JOIN inspection_batches ib ON ib.inspection_id = ui.inspection_id
WHERE NOT EXISTS (
  SELECT 1 FROM inspection_requests WHERE id = ui.inspection_id
)
GROUP BY ui.inspection_id, ib.location_id;

COMMIT;
