-- Precise stock correction for inflated BROODY PASTE and ODIMAFO at Head Office-Nsawam Stores
-- Includes audit trail entries in location_stock_logs.
--
-- Safety rules:
-- 1) Targets only Head Office-Nsawam Stores
-- 2) Targets only chemicals matching BROODY PASTE or ODIMAFO
-- 3) Corrects only positive deltas (inflation), where current_stock > expected_stock
--
-- Expected stock formula:
-- expected_stock = total_received - total_issued

BEGIN;

-- Ensure audit table exists in environments where add-location-stock-logs.sql
-- has not been executed yet.
CREATE TABLE IF NOT EXISTS location_stock_logs (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  change_type VARCHAR(50) NOT NULL,
  quantity_change NUMERIC NOT NULL,
  opening_stock NUMERIC,
  closing_stock NUMERIC,
  transaction_reference VARCHAR(100),
  transaction_type_id BIGINT,
  approval_status VARCHAR(50) DEFAULT 'not_required',
  approval_required_by VARCHAR(100),
  created_by INTEGER REFERENCES qcc_users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_location_stock_logs_chemical_location
  ON location_stock_logs(chemical_id, location_id);

CREATE INDEX IF NOT EXISTS idx_location_stock_logs_created_at
  ON location_stock_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_location_stock_logs_transaction_ref
  ON location_stock_logs(transaction_reference);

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
),
affected AS (
  SELECT
    cs.id AS stock_id,
    cs.chemical_id,
    cs.location_id,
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
    AND (COALESCE(cs.current_stock, 0) - (COALESCE(rs.total_received, 0) - COALESCE(isu.total_issued, 0))) > 0
),
updated AS (
  UPDATE chemical_stock cs
  SET
    current_stock = a.expected_stock,
    last_updated = NOW()
  FROM affected a
  WHERE cs.id = a.stock_id
  RETURNING
    cs.id AS stock_id,
    a.chemical_id,
    a.location_id,
    a.chemical_name,
    a.location_name,
    a.current_stock AS opening_stock,
    a.expected_stock AS closing_stock,
    (a.expected_stock - a.current_stock) AS quantity_change,
    a.total_received,
    a.total_issued,
    a.delta
)
INSERT INTO location_stock_logs (
  chemical_id,
  location_id,
  change_type,
  quantity_change,
  opening_stock,
  closing_stock,
  transaction_reference,
  transaction_type_id,
  approval_status,
  approval_required_by,
  created_by,
  created_at,
  updated_at
)
SELECT
  u.chemical_id,
  u.location_id,
  'adjustment',
  u.quantity_change,
  u.opening_stock,
  u.closing_stock,
  'stock_reconciliation_fix_2026-04-12',
  u.stock_id,
  'approved',
  'system-reconciliation',
  NULL,
  NOW(),
  NOW()
FROM updated u;

-- Post-fix verification for the targeted rows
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
FROM chemical_stock cs
JOIN chemicals c ON c.id = cs.chemical_id
JOIN qcc_locations l ON l.id = cs.location_id
LEFT JOIN receipt_summary rs ON rs.chemical_id = cs.chemical_id AND rs.location_id = cs.location_id
LEFT JOIN issuance_summary isu ON isu.chemical_id = cs.chemical_id AND isu.location_id = cs.location_id
WHERE (c.name ILIKE '%BROODY PASTE%' OR c.name ILIKE '%ODIMAFO%')
  AND l.name ILIKE '%Nsawam%'
ORDER BY c.name;

-- Audit trail review for this fix operation
SELECT
  lsl.id,
  lsl.change_type,
  lsl.quantity_change,
  lsl.opening_stock,
  lsl.closing_stock,
  lsl.transaction_reference,
  lsl.created_at,
  c.name AS chemical_name,
  ql.name AS location_name
FROM location_stock_logs lsl
JOIN chemicals c ON c.id = lsl.chemical_id
JOIN qcc_locations ql ON ql.id = lsl.location_id
WHERE lsl.transaction_reference = 'stock_reconciliation_fix_2026-04-12'
ORDER BY lsl.created_at DESC;

COMMIT;
