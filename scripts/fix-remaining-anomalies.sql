-- ============================================================================
-- FIX REMAINING STOCK ANOMALIES
-- ============================================================================

-- Fix 1: Correct ODIMAFO at Head Office from 90L to 89L (reconciliation mismatch)
UPDATE chemical_stock
SET 
  current_stock = 89.00,
  last_updated = NOW()
WHERE 
  chemical_id = 30
  AND location_id = 1
  AND current_stock = 90.00;

-- Fix 2: Set proper minimum and maximum thresholds for Ashanti Regional Office ODIMAFO
UPDATE chemical_stock
SET 
  minimum_stock = 5.00,
  maximum_stock = 100.00,
  last_updated = NOW()
WHERE 
  chemical_id = 30
  AND location_id = 2
  AND (minimum_stock = 0 OR maximum_stock = 0);

-- Verify fixes
SELECT 
  cs.id,
  c.name,
  ql.name as location,
  cs.current_stock,
  cs.minimum_stock,
  cs.maximum_stock,
  cs.last_updated,
  CASE 
    WHEN cs.current_stock > cs.maximum_stock * 1.2 THEN 'HIGH_INFLATION'
    WHEN cs.current_stock > cs.maximum_stock THEN 'EXCEEDS_MAX'
    WHEN cs.current_stock < cs.minimum_stock THEN 'LOW_STOCK'
    ELSE 'NORMAL'
  END as status
FROM chemical_stock cs
JOIN chemicals c ON cs.chemical_id = c.id
JOIN qcc_locations ql ON cs.location_id = ql.id
WHERE c.id = 30
ORDER BY ql.name;
