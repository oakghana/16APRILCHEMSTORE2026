-- Migration: Add Confirmation System for Chemical Issuances
-- This adds confirmation workflow, stock transfers, and edit restrictions

-- =====================================================
-- 1. Add confirmation status to chemical_issuances
-- =====================================================
ALTER TABLE chemical_issuances 
ADD COLUMN IF NOT EXISTS confirmation_status VARCHAR(20) DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS confirmed_by INTEGER REFERENCES qcc_users(id),
ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS rejected_by INTEGER REFERENCES qcc_users(id);

-- Add index for faster confirmation status queries
CREATE INDEX IF NOT EXISTS idx_issuances_confirmation_status ON chemical_issuances(confirmation_status);
CREATE INDEX IF NOT EXISTS idx_issuances_issued_to ON chemical_issuances(issued_to);

-- =====================================================
-- 2. Create stock_transfer_requests table
-- =====================================================
CREATE TABLE IF NOT EXISTS stock_transfer_requests (
  id SERIAL PRIMARY KEY,
  requested_by INTEGER NOT NULL REFERENCES qcc_users(id),
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  from_location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  to_location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  quantity NUMERIC NOT NULL,
  unit_type VARCHAR(20),
  reason TEXT,
  status VARCHAR(20) DEFAULT 'pending', -- pending, approved, rejected, cancelled
  requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  responded_by INTEGER REFERENCES qcc_users(id),
  responded_at TIMESTAMP WITH TIME ZONE,
  response_notes TEXT,
  executed_at TIMESTAMP WITH TIME ZONE,
  is_deactivated BOOLEAN DEFAULT FALSE,
  deactivated_at TIMESTAMP WITH TIME ZONE,
  deactivated_by INTEGER REFERENCES qcc_users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for stock transfer queries
CREATE INDEX IF NOT EXISTS idx_transfer_from_location ON stock_transfer_requests(from_location_id);
CREATE INDEX IF NOT EXISTS idx_transfer_to_location ON stock_transfer_requests(to_location_id);
CREATE INDEX IF NOT EXISTS idx_transfer_status ON stock_transfer_requests(status);
CREATE INDEX IF NOT EXISTS idx_transfer_requested_by ON stock_transfer_requests(requested_by);

-- Enable RLS
ALTER TABLE stock_transfer_requests ENABLE ROW LEVEL SECURITY;

-- Policy for stock_transfer_requests
DROP POLICY IF EXISTS "Allow all operations on stock_transfer_requests" ON stock_transfer_requests;
CREATE POLICY "Allow all operations on stock_transfer_requests" ON stock_transfer_requests FOR ALL USING (true);

-- =====================================================
-- 3. Create issuance_confirmations table for audit trail
-- =====================================================
CREATE TABLE IF NOT EXISTS issuance_confirmations (
  id SERIAL PRIMARY KEY,
  issuance_id INTEGER NOT NULL REFERENCES chemical_issuances(id) ON DELETE CASCADE,
  action VARCHAR(20) NOT NULL, -- confirmed, rejected
  action_by INTEGER NOT NULL REFERENCES qcc_users(id),
  action_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT,
  previous_status VARCHAR(20),
  new_status VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add index
CREATE INDEX IF NOT EXISTS idx_confirmations_issuance_id ON issuance_confirmations(issuance_id);

-- Enable RLS
ALTER TABLE issuance_confirmations ENABLE ROW LEVEL SECURITY;

-- Policy for issuance_confirmations
DROP POLICY IF EXISTS "Allow all operations on issuance_confirmations" ON issuance_confirmations;
CREATE POLICY "Allow all operations on issuance_confirmations" ON issuance_confirmations FOR ALL USING (true);

-- =====================================================
-- 4. Create notification_queue table for confirmations
-- =====================================================
CREATE TABLE IF NOT EXISTS confirmation_notifications (
  id SERIAL PRIMARY KEY,
  recipient_id INTEGER NOT NULL REFERENCES qcc_users(id),
  notification_type VARCHAR(50) NOT NULL, -- issuance_pending, issuance_confirmed, issuance_rejected, transfer_request, transfer_approved, transfer_rejected
  reference_id INTEGER NOT NULL, -- issuance_id or transfer_id
  reference_type VARCHAR(30) NOT NULL, -- issuance or transfer
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes
CREATE INDEX IF NOT EXISTS idx_conf_notif_recipient ON confirmation_notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_conf_notif_type ON confirmation_notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_conf_notif_is_read ON confirmation_notifications(is_read);

-- Enable RLS
ALTER TABLE confirmation_notifications ENABLE ROW LEVEL SECURITY;

-- Policy for confirmation_notifications
DROP POLICY IF EXISTS "Allow all operations on confirmation_notifications" ON confirmation_notifications;
CREATE POLICY "Allow all operations on confirmation_notifications" ON confirmation_notifications FOR ALL USING (true);

-- =====================================================
-- 5. Update existing issuances to 'confirmed' status
-- (Legacy data should be treated as confirmed)
-- =====================================================
UPDATE chemical_issuances 
SET confirmation_status = 'confirmed', 
    confirmed_at = created_at
WHERE confirmation_status IS NULL OR confirmation_status = 'pending';

-- =====================================================
-- 6. Create function to check if issuance is editable
-- (Within 7 days of creation)
-- =====================================================
CREATE OR REPLACE FUNCTION is_issuance_editable(
  p_issuance_id INTEGER,
  p_user_id INTEGER,
  p_is_admin BOOLEAN DEFAULT FALSE
) RETURNS BOOLEAN AS $$
DECLARE
  v_created_at TIMESTAMP WITH TIME ZONE;
  v_days_since_creation INTEGER;
BEGIN
  -- Get the issuance creation date
  SELECT created_at INTO v_created_at
  FROM chemical_issuances
  WHERE id = p_issuance_id;
  
  IF v_created_at IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Calculate days since creation
  v_days_since_creation := EXTRACT(DAY FROM NOW() - v_created_at);
  
  -- Admin can always edit
  IF p_is_admin THEN
    RETURN TRUE;
  END IF;
  
  -- Within 7 days, allow editing
  RETURN v_days_since_creation <= 7;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 7. Create function to check if receipt is editable
-- =====================================================
CREATE OR REPLACE FUNCTION is_receipt_editable(
  p_receipt_id INTEGER,
  p_user_id INTEGER,
  p_is_admin BOOLEAN DEFAULT FALSE
) RETURNS BOOLEAN AS $$
DECLARE
  v_created_at TIMESTAMP WITH TIME ZONE;
  v_days_since_creation INTEGER;
BEGIN
  -- Get the receipt creation date
  SELECT created_at INTO v_created_at
  FROM chemical_receipts
  WHERE id = p_receipt_id;
  
  IF v_created_at IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Calculate days since creation
  v_days_since_creation := EXTRACT(DAY FROM NOW() - v_created_at);
  
  -- Admin can always edit
  IF p_is_admin THEN
    RETURN TRUE;
  END IF;
  
  -- Within 7 days, allow editing
  RETURN v_days_since_creation <= 7;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 8. Create function to check pending confirmations
-- =====================================================
CREATE OR REPLACE FUNCTION has_pending_confirmations(
  p_user_id INTEGER,
  p_location_id INTEGER
) RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM chemical_issuances
    WHERE (issued_to = p_user_id OR to_location_id = p_location_id)
    AND confirmation_status = 'pending'
    AND (is_deactivated IS NULL OR is_deactivated = FALSE)
  );
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 9. Create function to get pending issuance count
-- =====================================================
CREATE OR REPLACE FUNCTION get_pending_issuance_count(
  p_user_id INTEGER,
  p_location_id INTEGER
) RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM chemical_issuances
  WHERE (issued_to = p_user_id OR to_location_id = p_location_id)
  AND confirmation_status = 'pending'
  AND (is_deactivated IS NULL OR is_deactivated = FALSE);
  
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 10. Add trigger to update stock only on confirmation
-- =====================================================
CREATE OR REPLACE FUNCTION handle_issuance_confirmation()
RETURNS TRIGGER AS $$
DECLARE
  v_issued_to_role VARCHAR(100);
  v_from_stock_id INTEGER;
  v_to_stock_id INTEGER;
  v_current_from_stock NUMERIC;
  v_current_to_stock NUMERIC;
  v_quantity NUMERIC;
BEGIN
  -- Only process when status changes to 'confirmed'
  IF NEW.confirmation_status = 'confirmed' AND 
     (OLD.confirmation_status IS NULL OR OLD.confirmation_status != 'confirmed') THEN
    
    -- Get the quantity to transfer
    v_quantity := COALESCE(NEW.number_of_units, NEW.total_volume, NEW.total_weight, 0);
    
    -- Get the role of the recipient
    SELECT ur.name INTO v_issued_to_role
    FROM qcc_users u
    JOIN user_roles ur ON u.role_id = ur.id
    WHERE u.id = NEW.issued_to;
    
    -- Deduct from source location
    SELECT id, current_stock INTO v_from_stock_id, v_current_from_stock
    FROM chemical_stock
    WHERE chemical_id = NEW.chemical_id AND location_id = NEW.from_location_id;
    
    IF v_from_stock_id IS NOT NULL THEN
      UPDATE chemical_stock
      SET current_stock = GREATEST(0, v_current_from_stock - v_quantity),
          last_updated = NOW()
      WHERE id = v_from_stock_id;
    END IF;
    
    -- Add to destination location (only if recipient is a store keeper)
    IF v_issued_to_role IN ('Regional Store Keeper', 'District Store Keeper') THEN
      SELECT id, current_stock INTO v_to_stock_id, v_current_to_stock
      FROM chemical_stock
      WHERE chemical_id = NEW.chemical_id AND location_id = NEW.to_location_id;
      
      IF v_to_stock_id IS NOT NULL THEN
        UPDATE chemical_stock
        SET current_stock = v_current_to_stock + v_quantity,
            last_updated = NOW()
        WHERE id = v_to_stock_id;
      ELSE
        -- Create new stock record for destination
        INSERT INTO chemical_stock (chemical_id, location_id, current_stock, minimum_stock, maximum_stock, last_updated)
        VALUES (NEW.chemical_id, NEW.to_location_id, v_quantity, 0, 10000, NOW());
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing trigger if exists and create new one
DROP TRIGGER IF EXISTS trigger_issuance_confirmation ON chemical_issuances;
CREATE TRIGGER trigger_issuance_confirmation
  AFTER UPDATE ON chemical_issuances
  FOR EACH ROW
  EXECUTE FUNCTION handle_issuance_confirmation();

-- =====================================================
-- 11. Create function to process stock transfer
-- =====================================================
CREATE OR REPLACE FUNCTION execute_stock_transfer(
  p_transfer_id INTEGER
) RETURNS BOOLEAN AS $$
DECLARE
  v_transfer RECORD;
  v_from_stock_id INTEGER;
  v_to_stock_id INTEGER;
  v_current_from_stock NUMERIC;
  v_current_to_stock NUMERIC;
BEGIN
  -- Get transfer details
  SELECT * INTO v_transfer
  FROM stock_transfer_requests
  WHERE id = p_transfer_id AND status = 'approved';
  
  IF v_transfer IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Get source stock
  SELECT id, current_stock INTO v_from_stock_id, v_current_from_stock
  FROM chemical_stock
  WHERE chemical_id = v_transfer.chemical_id AND location_id = v_transfer.from_location_id;
  
  IF v_from_stock_id IS NULL OR v_current_from_stock < v_transfer.quantity THEN
    RETURN FALSE; -- Insufficient stock
  END IF;
  
  -- Deduct from source
  UPDATE chemical_stock
  SET current_stock = v_current_from_stock - v_transfer.quantity,
      last_updated = NOW()
  WHERE id = v_from_stock_id;
  
  -- Get or create destination stock
  SELECT id, current_stock INTO v_to_stock_id, v_current_to_stock
  FROM chemical_stock
  WHERE chemical_id = v_transfer.chemical_id AND location_id = v_transfer.to_location_id;
  
  IF v_to_stock_id IS NOT NULL THEN
    UPDATE chemical_stock
    SET current_stock = v_current_to_stock + v_transfer.quantity,
        last_updated = NOW()
    WHERE id = v_to_stock_id;
  ELSE
    INSERT INTO chemical_stock (chemical_id, location_id, current_stock, minimum_stock, maximum_stock, last_updated)
    VALUES (v_transfer.chemical_id, v_transfer.to_location_id, v_transfer.quantity, 0, 10000, NOW());
  END IF;
  
  -- Mark transfer as executed
  UPDATE stock_transfer_requests
  SET executed_at = NOW(), updated_at = NOW()
  WHERE id = p_transfer_id;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;
