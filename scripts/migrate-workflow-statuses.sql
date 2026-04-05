-- Migration Script: Update old workflow statuses to new workflow
-- Run this AFTER reviewing test-requisition-workflows.sql results

-- ============================================
-- MIGRATE OLD DISTRICT/ZONAL STATUSES
-- ============================================
-- Old workflow: district_approved → zonal_approved → regional_approved → HO
-- New workflow: District Officer approves AND issues directly (status → issued)

-- Migrate district_approved to issued (District Officer now issues directly)
UPDATE chemical_requisitions
SET status = 'issued',
    updated_at = NOW()
WHERE status = 'district_approved'
  AND district_officer_id IS NOT NULL;

-- Migrate zonal_approved to issued (Zonal Head now issues directly)
UPDATE chemical_requisitions
SET status = 'issued',
    updated_at = NOW()
WHERE status = 'zonal_approved'
  AND zonal_officer_id IS NOT NULL;

-- ============================================
-- MIGRATE OLD HO STATUSES
-- ============================================
-- Old workflow had multi_approval_pending and other intermediate states
-- New workflow: pending → hod_approved → ho_approved → account_approved → issued

-- Remove multi_approval_pending - set to appropriate status based on approvals
UPDATE chemical_requisitions
SET status = CASE
    WHEN account_head_id IS NOT NULL THEN 'account_approved'
    WHEN executive_id IS NOT NULL THEN 'ho_approved'
    WHEN hod_id IS NOT NULL THEN 'hod_approved'
    ELSE 'pending'
  END,
    updated_at = NOW()
WHERE status = 'multi_approval_pending';

-- ============================================
-- VERIFY MIGRATION
-- ============================================
SELECT 
  status,
  COUNT(*) as count
FROM chemical_requisitions
GROUP BY status
ORDER BY count DESC;
