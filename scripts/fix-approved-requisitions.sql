-- Fix requisitions that have been approved by Account Head but still show as 'pending'
-- These should be 'approved' so Central Store Keeper can see them for issuance

UPDATE chemical_requisitions
SET status = 'approved'
WHERE account_head_id IS NOT NULL 
  AND account_head_approved_at IS NOT NULL
  AND status = 'pending';
