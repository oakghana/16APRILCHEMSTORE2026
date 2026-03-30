-- Diagnostic: Check status of requisitions that have been approved by Account Head
SELECT 
  id,
  requisition_number,
  status,
  account_head_id,
  account_head_approved_at,
  account_head_remarks,
  requested_by,
  created_at
FROM chemical_requisitions
WHERE account_head_id IS NOT NULL
ORDER BY updated_at DESC
LIMIT 5;
