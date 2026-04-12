-- One-time backfill: align inspection-related statuses across workflow tables.
-- Safe to run multiple times (idempotent updates/upserts).
--
-- What this script aligns:
-- 1) inspection_batches.inspection_status / lock state from inspection_requests.status
-- 2) preparation_rates.status from inspection_requests.status
-- 3) chemical_issuance_approval_status from latest inspection outcome per chemical
-- 4) chemical_receipts.inspection_status by batch_number (only if column exists)

BEGIN;

-- 1) Sync inspection_batches from inspection_requests
-- Some environments may not have all columns (inspection_status/is_locked/unlocked_at),
-- so build the UPDATE dynamically based on available columns.
DO $$
DECLARE
  has_inspection_status BOOLEAN;
  has_is_locked BOOLEAN;
  has_unlocked_at BOOLEAN;
  set_clause TEXT := '';
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'inspection_batches' AND column_name = 'inspection_status'
  ) INTO has_inspection_status;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'inspection_batches' AND column_name = 'is_locked'
  ) INTO has_is_locked;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'inspection_batches' AND column_name = 'unlocked_at'
  ) INTO has_unlocked_at;

  IF has_inspection_status THEN
    set_clause := set_clause ||
      'inspection_status = CASE '
      || 'WHEN req.req_status = ''completed'' THEN ''completed'' '
      || 'WHEN req.req_status = ''rejected'' THEN ''rejected'' '
      || 'ELSE COALESCE(ib.inspection_status, ''pending'') END';
  END IF;

  IF has_is_locked THEN
    IF set_clause <> '' THEN set_clause := set_clause || ', '; END IF;
    set_clause := set_clause ||
      'is_locked = CASE '
      || 'WHEN req.req_status = ''completed'' THEN false '
      || 'WHEN req.req_status = ''rejected'' THEN true '
      || 'ELSE COALESCE(ib.is_locked, true) END';
  END IF;

  IF has_unlocked_at THEN
    IF set_clause <> '' THEN set_clause := set_clause || ', '; END IF;
    set_clause := set_clause ||
      'unlocked_at = CASE '
      || 'WHEN req.req_status = ''completed'' THEN COALESCE(ib.unlocked_at, NOW()) '
      || 'ELSE ib.unlocked_at END';
  END IF;

  IF set_clause = '' THEN
    RAISE NOTICE 'Skipping inspection_batches sync: no compatible columns found.';
    RETURN;
  END IF;

  EXECUTE format($sql$
    WITH req AS (
      SELECT id, LOWER(COALESCE(status, 'pending')) AS req_status
      FROM inspection_requests
    )
    UPDATE inspection_batches ib
    SET %s
    FROM req
    WHERE ib.inspection_id = req.id
      AND req.req_status IN ('completed', 'rejected')
  $sql$, set_clause);
END $$;

-- 2) Sync preparation_rates.status from inspection_requests
WITH req AS (
  SELECT id, LOWER(COALESCE(status, 'pending')) AS req_status
  FROM inspection_requests
)
UPDATE preparation_rates pr
SET
  status = CASE
    WHEN req.req_status = 'completed' THEN 'completed'
    WHEN req.req_status = 'rejected' THEN 'rejected'
    ELSE COALESCE(pr.status, 'pending')
  END,
  updated_at = NOW()
FROM req
WHERE pr.inspection_id = req.id
  AND req.req_status IN ('completed', 'rejected');

-- 3) Upsert chemical_issuance_approval_status from latest inspection outcome per chemical
-- Build INSERT/UPDATE lists dynamically for environments where some columns may be absent.
DO $$
DECLARE
  rel_kind CHAR;
  has_chemical_name BOOLEAN;
  has_head_office_status BOOLEAN;
  has_research_status BOOLEAN;
  has_can_be_issued BOOLEAN;
  has_completed_at BOOLEAN;
  col_list TEXT := 'chemical_id';
  select_list TEXT := 'lo.chemical_id';
  update_set TEXT := '';
  conflict_clause TEXT;
BEGIN
  SELECT c.relkind
  INTO rel_kind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'chemical_issuance_approval_status'
  LIMIT 1;

  -- If this relation is a view/materialized view, skip write operations.
  IF rel_kind IN ('v', 'm') THEN
    RAISE NOTICE 'Skipping chemical_issuance_approval_status upsert: relation is a view.';
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chemical_issuance_approval_status' AND column_name = 'chemical_name'
  ) INTO has_chemical_name;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chemical_issuance_approval_status' AND column_name = 'head_office_inspection_status'
  ) INTO has_head_office_status;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chemical_issuance_approval_status' AND column_name = 'research_approval_status'
  ) INTO has_research_status;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chemical_issuance_approval_status' AND column_name = 'can_be_issued'
  ) INTO has_can_be_issued;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chemical_issuance_approval_status' AND column_name = 'inspection_completed_at'
  ) INTO has_completed_at;

  IF has_chemical_name THEN
    col_list := col_list || ', chemical_name';
    select_list := select_list || ', COALESCE(c.name, ''Unknown'')';
    update_set := update_set || CASE WHEN update_set = '' THEN '' ELSE ', ' END || 'chemical_name = EXCLUDED.chemical_name';
  END IF;

  IF has_head_office_status THEN
    col_list := col_list || ', head_office_inspection_status';
    select_list := select_list || ', lo.inspection_outcome';
    update_set := update_set || CASE WHEN update_set = '' THEN '' ELSE ', ' END || 'head_office_inspection_status = EXCLUDED.head_office_inspection_status';
  END IF;

  IF has_research_status THEN
    col_list := col_list || ', research_approval_status';
    select_list := select_list || ', COALESCE(cias.research_approval_status, ''pending'')';
    update_set := update_set || CASE WHEN update_set = '' THEN '' ELSE ', ' END || 'research_approval_status = EXCLUDED.research_approval_status';
  END IF;

  IF has_can_be_issued THEN
    col_list := col_list || ', can_be_issued';
    select_list := select_list || ', (lo.inspection_outcome = ''completed'')';
    update_set := update_set || CASE WHEN update_set = '' THEN '' ELSE ', ' END || 'can_be_issued = EXCLUDED.can_be_issued';
  END IF;

  IF has_completed_at THEN
    col_list := col_list || ', inspection_completed_at';
    select_list := select_list || ', CASE WHEN lo.inspection_outcome = ''completed'' THEN lo.outcome_at ELSE NULL END';
    update_set := update_set || CASE WHEN update_set = '' THEN '' ELSE ', ' END || 'inspection_completed_at = EXCLUDED.inspection_completed_at';
  END IF;

  IF update_set = '' THEN
    conflict_clause := 'DO NOTHING';
  ELSE
    conflict_clause := 'DO UPDATE SET ' || update_set;
  END IF;

  EXECUTE format($sql$
    WITH chemical_outcomes AS (
      SELECT
        ib.chemical_id,
        LOWER(COALESCE(ir.status, 'pending')) AS inspection_outcome,
        COALESCE(ir.updated_at, ir.created_at, NOW()) AS outcome_at,
        ROW_NUMBER() OVER (
          PARTITION BY ib.chemical_id
          ORDER BY COALESCE(ir.updated_at, ir.created_at, NOW()) DESC, ir.id DESC
        ) AS rn
      FROM inspection_batches ib
      JOIN inspection_requests ir ON ir.id = ib.inspection_id
      WHERE ib.chemical_id IS NOT NULL
        AND LOWER(COALESCE(ir.status, 'pending')) IN ('completed', 'rejected')
    ),
    latest_outcome AS (
      SELECT chemical_id, inspection_outcome, outcome_at
      FROM chemical_outcomes
      WHERE rn = 1
    )
    INSERT INTO chemical_issuance_approval_status (%s)
    SELECT %s
    FROM latest_outcome lo
    LEFT JOIN chemicals c ON c.id = lo.chemical_id
    LEFT JOIN chemical_issuance_approval_status cias ON cias.chemical_id = lo.chemical_id
    ON CONFLICT (chemical_id) %s
  $sql$, col_list, select_list, conflict_clause);
END $$;

-- 4) Optional sync: chemical_receipts.inspection_status by batch_number if column exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'chemical_receipts'
      AND column_name = 'inspection_status'
  ) THEN
    WITH batch_outcome AS (
      SELECT
        ib.batch_number,
        LOWER(COALESCE(ir.status, 'pending')) AS req_status,
        COALESCE(ir.updated_at, ir.created_at, NOW()) AS outcome_at,
        ROW_NUMBER() OVER (
          PARTITION BY ib.batch_number
          ORDER BY COALESCE(ir.updated_at, ir.created_at, NOW()) DESC, ir.id DESC
        ) AS rn
      FROM inspection_batches ib
      JOIN inspection_requests ir ON ir.id = ib.inspection_id
      WHERE ib.batch_number IS NOT NULL
        AND ib.batch_number <> ''
        AND LOWER(COALESCE(ir.status, 'pending')) IN ('completed', 'rejected')
    )
    UPDATE chemical_receipts cr
    SET inspection_status = CASE
      WHEN bo.req_status = 'completed' THEN 'approved'
      WHEN bo.req_status = 'rejected' THEN 'rejected'
      ELSE COALESCE(cr.inspection_status, 'pending')
    END
    FROM batch_outcome bo
    WHERE bo.rn = 1
      AND cr.batch_number = bo.batch_number;
  END IF;
END $$;

COMMIT;

-- Quick verification summary (schema-safe notices)
DO $$
DECLARE
  rec RECORD;
BEGIN
  RAISE NOTICE '--- inspection_requests status counts ---';
  FOR rec IN
    SELECT LOWER(COALESCE(status, 'pending')) AS status, COUNT(*) AS count
    FROM inspection_requests
    GROUP BY 1
    ORDER BY 1
  LOOP
    RAISE NOTICE '%: %', rec.status, rec.count;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'inspection_batches' AND column_name = 'inspection_status'
  ) THEN
    RAISE NOTICE '--- inspection_batches inspection_status counts ---';
    FOR rec IN
      SELECT LOWER(COALESCE(inspection_status, 'pending')) AS status, COUNT(*) AS count
      FROM inspection_batches
      GROUP BY 1
      ORDER BY 1
    LOOP
      RAISE NOTICE '%: %', rec.status, rec.count;
    END LOOP;
  ELSE
    RAISE NOTICE 'inspection_batches.inspection_status not found; summary skipped.';
  END IF;

  RAISE NOTICE '--- preparation_rates status counts ---';
  FOR rec IN
    SELECT LOWER(COALESCE(status, 'pending')) AS status, COUNT(*) AS count
    FROM preparation_rates
    GROUP BY 1
    ORDER BY 1
  LOOP
    RAISE NOTICE '%: %', rec.status, rec.count;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'chemical_issuance_approval_status'
      AND column_name = 'head_office_inspection_status'
  ) THEN
    RAISE NOTICE '--- chemical_issuance_approval_status head_office_inspection_status counts ---';
    FOR rec IN
      SELECT LOWER(COALESCE(head_office_inspection_status, 'pending')) AS status, COUNT(*) AS count
      FROM chemical_issuance_approval_status
      GROUP BY 1
      ORDER BY 1
    LOOP
      RAISE NOTICE '%: %', rec.status, rec.count;
    END LOOP;
  ELSE
    RAISE NOTICE 'chemical_issuance_approval_status.head_office_inspection_status not found; summary skipped.';
  END IF;
END $$;
