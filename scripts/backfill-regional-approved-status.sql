-- Backfill: Regional Manager approved requisitions that still show 'pending'
-- RM is the FINAL approver for regional requisitions, so status must be 'approved'
UPDATE chemical_requisitions
SET status = 'approved'
WHERE regional_manager_id IS NOT NULL
  AND status = 'pending';

-- Backfill: District Officer approved requisitions that still show 'pending'
-- DO is the FINAL approver for district requisitions, so status must be 'approved'
UPDATE chemical_requisitions
SET status = 'approved'
WHERE district_officer_id IS NOT NULL
  AND status = 'pending';

-- Confirm counts
SELECT 
  'regional_approved' AS type,
  COUNT(*) AS count
FROM chemical_requisitions
WHERE regional_manager_id IS NOT NULL AND status = 'approved'
UNION ALL
SELECT 
  'district_approved' AS type,
  COUNT(*) AS count
FROM chemical_requisitions
WHERE district_officer_id IS NOT NULL AND status = 'approved';
