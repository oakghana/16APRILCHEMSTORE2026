-- Step 1: Find chemical_stock rows with no matching chemical (orphaned from hard deletes)
-- and zero out their stock so they don't appear in inventory
UPDATE chemical_stock
SET current_stock = 0
WHERE chemical_id NOT IN (SELECT id FROM chemicals);

-- Step 2: Verify - show remaining active stock rows
SELECT
  cs.id,
  cs.chemical_id,
  cs.current_stock,
  c.name AS chemical_name,
  c.active
FROM chemical_stock cs
LEFT JOIN chemicals c ON c.id = cs.chemical_id
WHERE cs.current_stock > 0
ORDER BY cs.current_stock DESC;

-- Step 3: Report summary
SELECT
  'Orphaned stock rows zeroed' AS label,
  COUNT(*) AS count
FROM chemical_stock
WHERE chemical_id NOT IN (SELECT id FROM chemicals)
UNION ALL
SELECT
  'Active stock rows remaining' AS label,
  COUNT(*) AS count
FROM chemical_stock cs
INNER JOIN chemicals c ON c.id = cs.chemical_id
WHERE cs.current_stock > 0 AND c.active = true
UNION ALL
SELECT
  'Total active chemicals' AS label,
  COUNT(*) AS count
FROM chemicals
WHERE active = true;
