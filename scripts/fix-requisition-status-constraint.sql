-- Fix chemical_requisitions status constraint
-- The error "chemical_requisitions_status_check" suggests there's a CHECK constraint restricting allowed status values

-- First, let's see what the current constraint allows and fix it to support 'pending' status
BEGIN;

-- Drop the old constraint if it exists and doesn't allow 'pending'
ALTER TABLE chemical_requisitions
DROP CONSTRAINT IF EXISTS chemical_requisitions_status_check;

-- Add new constraint that allows all necessary statuses
ALTER TABLE chemical_requisitions
ADD CONSTRAINT chemical_requisitions_status_check
CHECK (status IN ('pending', 'approved', 'rejected', 'issued', 'cancelled', 'completed'));

-- Ensure any existing requisitions with invalid status are updated to 'pending'
UPDATE chemical_requisitions
SET status = 'pending'
WHERE status NOT IN ('pending', 'approved', 'rejected', 'issued', 'cancelled', 'completed');

COMMIT;
