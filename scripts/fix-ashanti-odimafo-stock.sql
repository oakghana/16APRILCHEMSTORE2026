-- Fix ODIMAFO stock anomaly at Ashanti Regional Office
-- Current incorrect value: 107 Liters (from double-counting bug)
-- Correct value: 17 Liters (actual issuance)

BEGIN;

-- Update ODIMAFO at Ashanti Regional Office from 107 to 17 Liters
UPDATE chemical_stock
SET 
  current_stock = 17,
  last_updated = NOW()
WHERE 
  chemical_id = (SELECT id FROM chemicals WHERE name = 'ODIMAFO' LIMIT 1)
  AND location_id = (SELECT id FROM qcc_locations WHERE name = 'Ashanti Regional Office' LIMIT 1)
  AND current_stock = 107;

-- Verify the update
SELECT 
  c.name as chemical,
  l.name as location,
  cs.current_stock,
  cs.reserved_stock,
  cs.minimum_stock,
  cs.maximum_stock,
  cs.last_updated
FROM chemical_stock cs
JOIN chemicals c ON cs.chemical_id = c.id
JOIN qcc_locations l ON cs.location_id = l.id
WHERE c.name = 'ODIMAFO' AND l.name = 'Ashanti Regional Office';

COMMIT;
