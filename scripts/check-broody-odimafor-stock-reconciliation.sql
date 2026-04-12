-- Check stock reconciliation for BROODY PASTE and ODIMAFO
-- Purpose: verify whether current_stock is legitimate or inflated.
--
-- Formula used:
-- expected_stock = total_receipts - total_issuances
-- delta = current_stock - expected_stock
--
-- If delta is large positive, stock may be inflated.

-- 1) Snapshot: current stock by location for the two chemicals
SELECT
  c.id AS chemical_id,
  c.name AS chemical_name,
  l.id AS location_id,
  l.name AS location_name,
  cs.current_stock,
  cs.reserved_stock,
  cs.minimum_stock,
  cs.maximum_stock,
  cs.last_updated
FROM chemical_stock cs
JOIN chemicals c ON c.id = cs.chemical_id
JOIN qcc_locations l ON l.id = cs.location_id
WHERE c.name ILIKE '%BROODY PASTE%'
   OR c.name ILIKE '%ODIMAFO%'
ORDER BY c.name, l.name;

-- 2) Full reconciliation by location for the two chemicals
WITH receipt_summary AS (
  SELECT
    cr.chemical_id,
    cr.location_id,
    SUM(COALESCE(cr.number_of_units, 0)) AS total_received
  FROM chemical_receipts cr
  WHERE COALESCE(cr.is_deactivated, false) = false
  GROUP BY cr.chemical_id, cr.location_id
),
issuance_summary AS (
  SELECT
    si.chemical_id,
    si.from_location_id AS location_id,
    SUM(COALESCE(si.quantity_issued, 0)) AS total_issued
  FROM staff_issuances si
  WHERE COALESCE(si.is_deactivated, false) = false
  GROUP BY si.chemical_id, si.from_location_id
)
SELECT
  c.name AS chemical_name,
  l.name AS location_name,
  COALESCE(rs.total_received, 0) AS total_received,
  COALESCE(isu.total_issued, 0) AS total_issued,
  (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0)) AS expected_stock,
  COALESCE(cs.current_stock, 0) AS current_stock,
  (COALESCE(cs.current_stock, 0) - (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0))) AS delta,
  CASE
    WHEN ABS(COALESCE(cs.current_stock, 0) - (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0))) <= 0.001 THEN 'MATCH'
    ELSE 'MISMATCH'
  END AS reconciliation_status
FROM chemicals c
CROSS JOIN qcc_locations l
LEFT JOIN chemical_stock cs ON cs.chemical_id = c.id AND cs.location_id = l.id
LEFT JOIN receipt_summary rs ON rs.chemical_id = c.id AND rs.location_id = l.id
LEFT JOIN issuance_summary isu ON isu.chemical_id = c.id AND isu.location_id = l.id
WHERE c.name ILIKE '%BROODY PASTE%'
   OR c.name ILIKE '%ODIMAFO%'
ORDER BY c.name, l.name;

-- 3) Focused view for Head Office-Nsawam Stores only
WITH receipt_summary AS (
  SELECT
    cr.chemical_id,
    cr.location_id,
    SUM(COALESCE(cr.number_of_units, 0)) AS total_received
  FROM chemical_receipts cr
  WHERE COALESCE(cr.is_deactivated, false) = false
  GROUP BY cr.chemical_id, cr.location_id
),
issuance_summary AS (
  SELECT
    si.chemical_id,
    si.from_location_id AS location_id,
    SUM(COALESCE(si.quantity_issued, 0)) AS total_issued
  FROM staff_issuances si
  WHERE COALESCE(si.is_deactivated, false) = false
  GROUP BY si.chemical_id, si.from_location_id
)
SELECT
  c.name AS chemical_name,
  l.name AS location_name,
  COALESCE(rs.total_received, 0) AS total_received,
  COALESCE(isu.total_issued, 0) AS total_issued,
  (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0)) AS expected_stock,
  COALESCE(cs.current_stock, 0) AS current_stock,
  (COALESCE(cs.current_stock, 0) - (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0))) AS delta
FROM chemical_stock cs
JOIN chemicals c ON c.id = cs.chemical_id
JOIN qcc_locations l ON l.id = cs.location_id
LEFT JOIN receipt_summary rs ON rs.chemical_id = cs.chemical_id AND rs.location_id = cs.location_id
LEFT JOIN issuance_summary isu ON isu.chemical_id = cs.chemical_id AND isu.location_id = cs.location_id
WHERE (c.name ILIKE '%BROODY PASTE%' OR c.name ILIKE '%ODIMAFO%')
  AND l.name ILIKE '%Nsawam%'
ORDER BY c.name;
