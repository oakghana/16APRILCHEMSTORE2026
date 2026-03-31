-- Fix: QC-REQ-00003 was issued (voucher AHS-REqui-23 generated) but status is still 'approved'.
-- Set it to 'issued' so it no longer appears in the RSK issuance queue,
-- and so the Obuasi DSK confirmation tab can match it correctly.
UPDATE chemical_requisitions
SET status = 'issued', updated_at = NOW()
WHERE requisition_number = 'QC-REQ-00003'
  AND status = 'approved';

-- Also fix any other requisitions that have a corresponding unconfirmed chemical_issuance
-- but are still 'approved' (meaning voucher was generated before the status fix).
UPDATE chemical_requisitions cr
SET status = 'issued', updated_at = NOW()
FROM chemical_issuances ci
WHERE ci.requisition_number = cr.requisition_number
  AND ci.confirmed = false
  AND cr.status = 'approved';

-- Verify
SELECT cr.requisition_number, cr.status, ci.confirmed, ci.to_location_id
FROM chemical_requisitions cr
JOIN chemical_issuances ci ON ci.requisition_number = cr.requisition_number
ORDER BY cr.updated_at DESC
LIMIT 10;
