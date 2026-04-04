-- Add column to track if a specific chemical in a batch has been inspected
-- This ensures per-chemical inspection tracking

ALTER TABLE inspection_batches
ADD COLUMN IF NOT EXISTS chemical_inspection_completed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS individual_inspection_status VARCHAR DEFAULT 'pending';

-- Add index for faster filtering of inspected chemicals
CREATE INDEX IF NOT EXISTS idx_inspection_batches_chemical_status 
ON inspection_batches(chemical_id, location_id, individual_inspection_status);

-- Add comment explaining the new behavior
COMMENT ON COLUMN inspection_batches.individual_inspection_status IS 
'Tracks inspection status per-chemical: pending, in_progress, completed. Used to prevent already-inspected chemicals from appearing in new inspection requests.';

-- Create view to get uninspected chemicals available for new inspection requests
CREATE OR REPLACE VIEW uninspected_chemicals_for_inspection AS
SELECT 
  cs.id,
  cs.chemical_id,
  cs.location_id,
  cs.current_stock,
  c.name as chemical_name,
  c.measurement_unit,
  ql.name as location_name
FROM chemical_stock cs
JOIN chemicals c ON cs.chemical_id = c.id
JOIN qcc_locations ql ON cs.location_id = ql.id
WHERE cs.current_stock > 0
  AND NOT EXISTS (
    -- Exclude chemicals that have completed inspection batches
    SELECT 1 FROM inspection_batches ib
    WHERE ib.chemical_id = cs.chemical_id
      AND ib.location_id = cs.location_id
      AND ib.is_locked = true
      AND (
        ib.individual_inspection_status = 'completed'
        OR EXISTS (
          SELECT 1 FROM inspection_requests ir
          WHERE ir.id = ib.inspection_id
            AND ir.status = 'completed'
        )
      )
  );

-- Update existing locked batches to mark them as completed if their inspection is completed
UPDATE inspection_batches ib
SET individual_inspection_status = 'completed',
    chemical_inspection_completed_at = ir.updated_at
FROM inspection_requests ir
WHERE ib.inspection_id = ir.id
  AND ir.status = 'completed'
  AND ib.is_locked = true
  AND ib.individual_inspection_status = 'pending';
