-- Backfill chemical_issuances.to_location_id from chemical_requisitions.location_id
-- For records where to_location_id is NULL but requisition_number matches a known requisition
UPDATE chemical_issuances ci
SET to_location_id = cr.location_id
FROM chemical_requisitions cr
WHERE ci.requisition_number = cr.requisition_number
  AND ci.to_location_id IS NULL
  AND cr.location_id IS NOT NULL;

-- Also backfill from_location_id from storekeeper's location via issued_by user
UPDATE chemical_issuances ci
SET from_location_id = u.location_id
FROM qcc_users u
WHERE ci.issued_by = u.id
  AND ci.from_location_id IS NULL
  AND u.location_id IS NOT NULL;

-- Show results
SELECT
  ci.id,
  ci.requisition_number,
  ci.from_location_id,
  ci.to_location_id,
  ci.confirmed,
  cr.status AS requisition_status
FROM chemical_issuances ci
LEFT JOIN chemical_requisitions cr ON ci.requisition_number = cr.requisition_number
ORDER BY ci.created_at DESC
LIMIT 20;
