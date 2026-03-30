-- Verify requisitions have been updated to 'approved' status
SELECT 
  id,
  requisition_number,
  status,
  executive_approved_at,
  account_head_approved_at,
  created_at
FROM chemical_requisitions
WHERE (executive_approved_at IS NOT NULL OR account_head_approved_at IS NOT NULL)
ORDER BY updated_at DESC
LIMIT 10;
