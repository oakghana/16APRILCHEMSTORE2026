-- Global protection against stock inflation during edits
-- Applies across all roles/modules by enforcing DB-level consistency.
--
-- What this script does:
-- 1) Prevents duplicate active receipt rows for the same voucher line key
--    (batch_number + chemical_id + location_id + receipt_date).
-- 2) Recalculates chemical_stock.current_stock after ANY INSERT/UPDATE/DELETE on:
--    - chemical_receipts
--    - staff_issuances
--    using canonical formula per location/chemical:
--    current_stock = total_received - total_issued
--
-- Notes:
-- - Uses number_of_units with fallback to total_volume/total_weight for receipts.
-- - Respects soft delete flags (is_deactivated=false only).
-- - Recomputes both OLD and NEW location/chemical pairs on UPDATE to avoid drift.

BEGIN;

-- 1) Duplicate guard for active receipt rows (prevents additive edit re-inserts)
CREATE UNIQUE INDEX IF NOT EXISTS uq_receipts_active_batch_chemical_location_date
ON chemical_receipts (batch_number, chemical_id, location_id, receipt_date)
WHERE COALESCE(is_deactivated, false) = false;

-- 2) Deterministic stock recalculation for one chemical/location pair
CREATE OR REPLACE FUNCTION recalc_stock_for_pair(
  p_chemical_id INTEGER,
  p_location_id INTEGER
) RETURNS VOID AS $$
DECLARE
  v_received NUMERIC := 0;
  v_issued NUMERIC := 0;
  v_new_stock NUMERIC := 0;
  v_stock_id BIGINT;
BEGIN
  IF p_chemical_id IS NULL OR p_location_id IS NULL THEN
    RETURN;
  END IF;

  SELECT COALESCE(SUM(COALESCE(cr.number_of_units, cr.total_volume, cr.total_weight, 0)), 0)
    INTO v_received
  FROM chemical_receipts cr
  WHERE cr.chemical_id = p_chemical_id
    AND cr.location_id = p_location_id
    AND COALESCE(cr.is_deactivated, false) = false;

  SELECT COALESCE(SUM(COALESCE(si.quantity_issued, 0)), 0)
    INTO v_issued
  FROM staff_issuances si
  WHERE si.chemical_id = p_chemical_id
    AND si.from_location_id = p_location_id
    AND COALESCE(si.is_deactivated, false) = false;

  v_new_stock := GREATEST(0, v_received - v_issued);

  SELECT cs.id
    INTO v_stock_id
  FROM chemical_stock cs
  WHERE cs.chemical_id = p_chemical_id
    AND cs.location_id = p_location_id
  LIMIT 1;

  IF v_stock_id IS NULL THEN
    INSERT INTO chemical_stock (
      chemical_id,
      location_id,
      current_stock,
      minimum_stock,
      maximum_stock,
      last_updated
    )
    VALUES (
      p_chemical_id,
      p_location_id,
      v_new_stock,
      0,
      10000,
      NOW()
    );
  ELSE
    UPDATE chemical_stock
    SET current_stock = v_new_stock,
        last_updated = NOW()
    WHERE id = v_stock_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- 3) Trigger function for receipt changes
CREATE OR REPLACE FUNCTION trg_recalc_stock_after_receipt_change()
RETURNS TRIGGER AS $$
BEGIN
  -- Recalc old pair (for UPDATE/DELETE)
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM recalc_stock_for_pair(OLD.chemical_id, OLD.location_id);
  END IF;

  -- Recalc new pair (for INSERT/UPDATE)
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM recalc_stock_for_pair(NEW.chemical_id, NEW.location_id);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 4) Trigger function for issuance changes
CREATE OR REPLACE FUNCTION trg_recalc_stock_after_issuance_change()
RETURNS TRIGGER AS $$
BEGIN
  -- Recalc old source pair (for UPDATE/DELETE)
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM recalc_stock_for_pair(OLD.chemical_id, OLD.from_location_id);
  END IF;

  -- Recalc new source pair (for INSERT/UPDATE)
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM recalc_stock_for_pair(NEW.chemical_id, NEW.from_location_id);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 5) Attach triggers
DROP TRIGGER IF EXISTS trg_receipt_recalc_stock ON chemical_receipts;
CREATE TRIGGER trg_receipt_recalc_stock
AFTER INSERT OR UPDATE OR DELETE ON chemical_receipts
FOR EACH ROW
EXECUTE FUNCTION trg_recalc_stock_after_receipt_change();

DROP TRIGGER IF EXISTS trg_issuance_recalc_stock ON staff_issuances;
CREATE TRIGGER trg_issuance_recalc_stock
AFTER INSERT OR UPDATE OR DELETE ON staff_issuances
FOR EACH ROW
EXECUTE FUNCTION trg_recalc_stock_after_issuance_change();

-- 6) One-time backfill to synchronize existing stock using the same formula
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT DISTINCT chemical_id, location_id
    FROM (
      SELECT cr.chemical_id, cr.location_id
      FROM chemical_receipts cr
      WHERE COALESCE(cr.is_deactivated, false) = false

      UNION

      SELECT si.chemical_id, si.from_location_id AS location_id
      FROM staff_issuances si
      WHERE COALESCE(si.is_deactivated, false) = false

      UNION

      SELECT cs.chemical_id, cs.location_id
      FROM chemical_stock cs
    ) x
  LOOP
    PERFORM recalc_stock_for_pair(rec.chemical_id, rec.location_id);
  END LOOP;
END;
$$;

COMMIT;

-- Verification query (run after commit)
-- SELECT c.name AS chemical_name, l.name AS location_name, cs.current_stock
-- FROM chemical_stock cs
-- JOIN chemicals c ON c.id = cs.chemical_id
-- JOIN qcc_locations l ON l.id = cs.location_id
-- WHERE c.name ILIKE '%BROODY PASTE%' OR c.name ILIKE '%ODIMAFO%'
-- ORDER BY c.name, l.name;
