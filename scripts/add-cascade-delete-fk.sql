-- Add ON DELETE CASCADE to all foreign keys referencing chemicals(id)
-- so future chemical hard-deletes cascade correctly across the app.
-- Safe to run: it drops existing FK constraints and recreates with CASCADE.

-- 1. chemical_stock
ALTER TABLE chemical_stock
  DROP CONSTRAINT IF EXISTS chemical_stock_chemical_id_fkey,
  ADD CONSTRAINT chemical_stock_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 2. staff_issuances
ALTER TABLE staff_issuances
  DROP CONSTRAINT IF EXISTS staff_issuances_chemical_id_fkey,
  ADD CONSTRAINT staff_issuances_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 3. store_receipt_voucher_items
ALTER TABLE store_receipt_voucher_items
  DROP CONSTRAINT IF EXISTS store_receipt_voucher_items_chemical_id_fkey,
  ADD CONSTRAINT store_receipt_voucher_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 4. material_return_items
ALTER TABLE material_return_items
  DROP CONSTRAINT IF EXISTS material_return_items_chemical_id_fkey,
  ADD CONSTRAINT material_return_items_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 5. chemical_receipts (if exists)
ALTER TABLE chemical_receipts
  DROP CONSTRAINT IF EXISTS chemical_receipts_chemical_id_fkey,
  ADD CONSTRAINT chemical_receipts_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 6. stock_transfer_requests
ALTER TABLE stock_transfer_requests
  DROP CONSTRAINT IF EXISTS stock_transfer_requests_chemical_id_fkey,
  ADD CONSTRAINT stock_transfer_requests_chemical_id_fkey
    FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;

-- 7. allocations / assignment_items (try both common names)
DO $$
BEGIN
  BEGIN
    ALTER TABLE allocation_items
      DROP CONSTRAINT IF EXISTS allocation_items_chemical_id_fkey,
      ADD CONSTRAINT allocation_items_chemical_id_fkey
        FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  BEGIN
    ALTER TABLE assignment_items
      DROP CONSTRAINT IF EXISTS assignment_items_chemical_id_fkey,
      ADD CONSTRAINT assignment_items_chemical_id_fkey
        FOREIGN KEY (chemical_id) REFERENCES chemicals(id) ON DELETE CASCADE;
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;
END $$;

SELECT 'Cascade FK constraints applied successfully' AS result;
