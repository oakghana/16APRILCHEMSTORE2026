-- ============================================================
-- Cascade Delete: chemicals → all dependent tables
-- Only adds cascade to FKs that reference chemicals(id)
-- Safe: wraps each in a DO block so partial failures don't abort all
-- ============================================================

-- 1. chemical_stock
DO $$ BEGIN
  ALTER TABLE chemical_stock DROP CONSTRAINT IF EXISTS chemical_stock_chemical_id_fkey;
  ALTER TABLE chemical_stock
    ADD CONSTRAINT chemical_stock_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'chemical_stock fk: %', SQLERRM;
END $$;

-- 2. chemical_issuances
DO $$ BEGIN
  ALTER TABLE chemical_issuances DROP CONSTRAINT IF EXISTS chemical_issuances_chemical_id_fkey;
  ALTER TABLE chemical_issuances
    ADD CONSTRAINT chemical_issuances_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'chemical_issuances fk: %', SQLERRM;
END $$;

-- 3. chemical_receipts
DO $$ BEGIN
  ALTER TABLE chemical_receipts DROP CONSTRAINT IF EXISTS chemical_receipts_chemical_id_fkey;
  ALTER TABLE chemical_receipts
    ADD CONSTRAINT chemical_receipts_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'chemical_receipts fk: %', SQLERRM;
END $$;

-- 4. staff_issuances
DO $$ BEGIN
  ALTER TABLE staff_issuances DROP CONSTRAINT IF EXISTS staff_issuances_chemical_id_fkey;
  ALTER TABLE staff_issuances
    ADD CONSTRAINT staff_issuances_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'staff_issuances fk: %', SQLERRM;
END $$;

-- 5. store_receipt_voucher_items
DO $$ BEGIN
  ALTER TABLE store_receipt_voucher_items DROP CONSTRAINT IF EXISTS store_receipt_voucher_items_chemical_id_fkey;
  ALTER TABLE store_receipt_voucher_items
    ADD CONSTRAINT store_receipt_voucher_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'store_receipt_voucher_items fk: %', SQLERRM;
END $$;

-- 6. material_return_items
DO $$ BEGIN
  ALTER TABLE material_return_items DROP CONSTRAINT IF EXISTS material_return_items_chemical_id_fkey;
  ALTER TABLE material_return_items
    ADD CONSTRAINT material_return_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'material_return_items fk: %', SQLERRM;
END $$;

-- 7. waybill_items
DO $$ BEGIN
  ALTER TABLE waybill_items DROP CONSTRAINT IF EXISTS waybill_items_chemical_id_fkey;
  ALTER TABLE waybill_items
    ADD CONSTRAINT waybill_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'waybill_items fk: %', SQLERRM;
END $$;

-- 8. goods_return_items
DO $$ BEGIN
  ALTER TABLE goods_return_items DROP CONSTRAINT IF EXISTS goods_return_items_chemical_id_fkey;
  ALTER TABLE goods_return_items
    ADD CONSTRAINT goods_return_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'goods_return_items fk: %', SQLERRM;
END $$;

-- 9. chemical_assignments
DO $$ BEGIN
  ALTER TABLE chemical_assignments DROP CONSTRAINT IF EXISTS chemical_assignments_chemical_id_fkey;
  ALTER TABLE chemical_assignments
    ADD CONSTRAINT chemical_assignments_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'chemical_assignments fk: %', SQLERRM;
END $$;

-- 10. authorization_requests
DO $$ BEGIN
  ALTER TABLE authorization_requests DROP CONSTRAINT IF EXISTS authorization_requests_chemical_id_fkey;
  ALTER TABLE authorization_requests
    ADD CONSTRAINT authorization_requests_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'authorization_requests fk: %', SQLERRM;
END $$;

-- 11. chemical_requests
DO $$ BEGIN
  ALTER TABLE chemical_requests DROP CONSTRAINT IF EXISTS chemical_requests_chemical_id_fkey;
  ALTER TABLE chemical_requests
    ADD CONSTRAINT chemical_requests_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'chemical_requests fk: %', SQLERRM;
END $$;

-- 12. stores_requisition_items
DO $$ BEGIN
  ALTER TABLE stores_requisition_items DROP CONSTRAINT IF EXISTS stores_requisition_items_chemical_id_fkey;
  ALTER TABLE stores_requisition_items
    ADD CONSTRAINT stores_requisition_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'stores_requisition_items fk: %', SQLERRM;
END $$;

-- 13. transactions
DO $$ BEGIN
  ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_chemical_id_fkey;
  ALTER TABLE transactions
    ADD CONSTRAINT transactions_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'transactions fk: %', SQLERRM;
END $$;

-- Verify all constraints were added
SELECT
  tc.table_name,
  tc.constraint_name,
  rc.delete_rule
FROM information_schema.table_constraints tc
JOIN information_schema.referential_constraints rc
  ON tc.constraint_name = rc.constraint_name
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
WHERE kcu.column_name = 'chemical_id'
  AND rc.delete_rule = 'CASCADE'
ORDER BY tc.table_name;
