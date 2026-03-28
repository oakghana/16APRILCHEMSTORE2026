-- ============================================================
-- Cascade delete / deactivation for chemicals
-- When a chemical is deleted (is_deactivated=true / active=false)
-- all related stock, issuances, receipts, allocations and
-- analytics should reflect the deletion immediately.
-- We also clean up orphaned chemical_stock rows for deactivated
-- chemicals and update active flags consistently.
-- ============================================================

-- 1. Sync active and is_deactivated to be consistent
--    Some rows have active=false but is_deactivated is NULL/false
UPDATE chemicals
SET is_deactivated = TRUE,
    active = FALSE,
    deactivated_at = COALESCE(deactivated_at, NOW())
WHERE active = FALSE AND (is_deactivated IS NULL OR is_deactivated = FALSE);

UPDATE chemicals
SET active = FALSE
WHERE is_deactivated = TRUE AND active = TRUE;

-- 2. Zero-out chemical_stock for deactivated chemicals
--    so inventory figures are accurate
UPDATE chemical_stock
SET current_stock = 0,
    last_updated   = NOW()
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
);

-- 3. Mark staff_issuances as deactivated for deactivated chemicals
UPDATE staff_issuances
SET is_deactivated  = TRUE,
    deactivated_at  = COALESCE(deactivated_at, NOW())
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
)
AND (is_deactivated IS NULL OR is_deactivated = FALSE);

-- 4. Mark chemical_issuances as deactivated for deactivated chemicals
UPDATE chemical_issuances
SET is_deactivated = TRUE,
    deactivated_at = COALESCE(deactivated_at, NOW())
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
)
AND (is_deactivated IS NULL OR is_deactivated = FALSE);

-- 5. Mark chemical_receipts as deactivated for deactivated chemicals
UPDATE chemical_receipts
SET is_deactivated = TRUE,
    deactivated_at = COALESCE(deactivated_at, NOW())
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
)
AND (is_deactivated IS NULL OR is_deactivated = FALSE);

-- 6. Deactivate chemical_allocations_research for deactivated chemicals
UPDATE chemical_allocations_research
SET is_deactivated      = TRUE,
    deactivated_at      = COALESCE(deactivated_at, NOW()),
    deactivation_reason = COALESCE(deactivation_reason, 'Parent chemical deleted')
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
)
AND (is_deactivated IS NULL OR is_deactivated = FALSE);

-- 7. Deactivate chemical_assignments for deactivated chemicals
UPDATE chemical_assignments
SET is_deactivated  = TRUE,
    deactivated_at  = COALESCE(deactivated_at, NOW()),
    active          = FALSE
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
)
AND (is_deactivated IS NULL OR is_deactivated = FALSE);

-- 8. Nullify waybill_items that reference deactivated chemicals
--    (set chemical_id to NULL to preserve waybill but remove bad refs)
-- We keep the rows but mark them so reports can filter them out
-- This is safe as waybill_items.chemical_id has no NOT NULL constraint.
UPDATE waybill_items
SET chemical_id = NULL
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
);

-- 9. Clean up goods_return_items
UPDATE goods_return_items
SET chemical_id = NULL
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
);

-- 10. Clean up material_return_items (preserve records, nullify chem ref)
UPDATE material_return_items
SET chemical_id = NULL
WHERE chemical_id IN (
    SELECT id FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE
);

-- Verification queries (results will appear in logs)
SELECT 'Deactivated chemicals' AS label, COUNT(*) AS count
FROM chemicals WHERE is_deactivated = TRUE OR active = FALSE;

SELECT 'Active chemical_stock rows for deactivated chemicals' AS label, COUNT(*) AS count
FROM chemical_stock cs
JOIN chemicals c ON c.id = cs.chemical_id
WHERE (c.is_deactivated = TRUE OR c.active = FALSE)
  AND cs.current_stock > 0;

SELECT 'Active chemicals remaining' AS label, COUNT(*) AS count
FROM chemicals WHERE is_deactivated = FALSE AND active = TRUE;
