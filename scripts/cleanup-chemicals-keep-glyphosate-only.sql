-- Clean up database: Keep only Glyphosate 480 SL, delete other 5 chemicals
-- This will cascade-delete their chemical_stock rows via FK constraints

BEGIN;

-- List chemicals to delete
DO $$
DECLARE
  chem_record RECORD;
BEGIN
  FOR chem_record IN
    SELECT id, name FROM chemicals 
    WHERE id != 1 AND active = true
    ORDER BY id
  LOOP
    RAISE NOTICE 'Deleting chemical: ID %, Name: %', chem_record.id, chem_record.name;
  END LOOP;
END $$;

-- Delete all chemicals except Glyphosate 480 SL (ID 1)
DELETE FROM chemicals 
WHERE id != 1 AND active = true;

-- Verify: should have exactly 1 active chemical
SELECT COUNT(*) as remaining_chemicals FROM chemicals WHERE active = true;

-- Verify: should have exactly 2 stock rows (Glyphosate at 2 locations)
SELECT COUNT(*) as remaining_stock_rows FROM chemical_stock WHERE current_stock > 0;

COMMIT;
