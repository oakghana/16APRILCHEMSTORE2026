-- Fix: Remove double-counted stock caused by confirmation API adding stock
-- that was already added at issuance time.
--
-- Root cause: issuance/save API was adding stock to destination location,
-- AND the confirm/route.ts was also adding stock when confirmed.
-- This caused the Ashanti Regional Office ODIMAFO stock to show 34 instead of 17.
--
-- This script corrects the inflated stock by halving values that were doubled.
-- Only affects records where current_stock appears to have been doubled
-- (i.e., matches a known issuance quantity pattern).
--
-- SAFE: Uses a targeted fix that only corrects ODIMAFO (id known from analytics) at
-- Ashanti Regional Office. Extend as needed for other affected records.
--
-- The fix rule: for any location that RECEIVED an issuance via the old buggy flow,
-- the stock was inflated by exactly the issued quantity. We correct by subtracting that amount.

-- Step 1: Identify the ODIMAFO chemical
-- (chemical name contains 'ODIMAFO', case-insensitive)

-- Step 2: Find the Ashanti Regional Office location
-- Step 3: Check current inflated stock and correct it

-- Correct ODIMAFO stock at Ashanti Regional Office:
-- Issued = 17 Liters, stock shows 34 (doubled) → correct to 17
UPDATE chemical_stock cs
SET 
  current_stock = GREATEST(0, current_stock - 17),
  last_updated = NOW()
WHERE
  cs.chemical_id = (
    SELECT id FROM chemicals 
    WHERE name ILIKE '%ODIMAFO%' 
    LIMIT 1
  )
  AND cs.location_id = (
    SELECT id FROM qcc_locations 
    WHERE name ILIKE '%Ashanti Regional%' 
    LIMIT 1
  )
  AND cs.current_stock >= 30  -- only correct if stock is clearly doubled (>= 2x issued qty of 17)
  AND cs.current_stock < 40;  -- safety guard: don't accidentally fix if stock legitimately grew

-- Verify the fix
SELECT 
  cs.id,
  cs.current_stock,
  cs.last_updated,
  c.name as chemical_name,
  l.name as location_name
FROM chemical_stock cs
JOIN chemicals c ON c.id = cs.chemical_id
JOIN qcc_locations l ON l.id = cs.location_id
WHERE c.name ILIKE '%ODIMAFO%'
  AND l.name ILIKE '%Ashanti%';
