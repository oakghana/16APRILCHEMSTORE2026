-- Fix departments table: add is_active boolean column (derived from status)
-- and activate all existing departments so they show in dropdowns

-- Step 1: Add is_active boolean column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
    AND table_name = 'departments'
    AND column_name = 'is_active'
  ) THEN
    ALTER TABLE departments ADD COLUMN is_active boolean DEFAULT true;
  END IF;
END $$;

-- Step 2: Sync is_active from status column for existing rows
UPDATE departments
SET is_active = CASE WHEN status = 'active' THEN true ELSE false END
WHERE status IS NOT NULL;

-- Step 3: Set all existing departments to active (status = 'active', is_active = true)
-- They were all showing as Inactive because is_active was NULL
UPDATE departments
SET is_active = true, status = 'active'
WHERE is_active IS NULL OR is_active = false;

-- Step 4: Confirm results
SELECT id, name, status, is_active FROM departments ORDER BY name;
