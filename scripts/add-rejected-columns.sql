-- Add missing rejected_at column to inspection_confirmations table
ALTER TABLE inspection_confirmations
ADD COLUMN IF NOT EXISTS rejected_at timestamp with time zone;

-- Add missing rejected_by column to inspection_confirmations table
ALTER TABLE inspection_confirmations
ADD COLUMN IF NOT EXISTS rejected_by integer;
