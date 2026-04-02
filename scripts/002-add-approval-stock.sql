-- Migration: Add Dual Stock Tracking at Head Office
-- approval_stock = Stock available for requisition approvals
-- current_stock = Issuance Stock (physical stock available for issuing)

-- 1. Add approval_stock column to chemical_stock table
ALTER TABLE chemical_stock 
ADD COLUMN IF NOT EXISTS approval_stock NUMERIC DEFAULT 0;

-- 2. Initialize approval_stock to match current_stock for existing records
UPDATE chemical_stock 
SET approval_stock = current_stock 
WHERE approval_stock = 0 OR approval_stock IS NULL;

-- 3. Add comment to clarify the dual-stock system
COMMENT ON COLUMN chemical_stock.approval_stock IS 'Stock available for HO Executive to approve requisitions. Decremented when approved, before physical issuance.';
COMMENT ON COLUMN chemical_stock.current_stock IS 'Physical stock available for issuance. Decremented when Central Store Keeper actually issues chemicals.';

-- 4. Add a constraint to ensure approval_stock doesn't go negative
ALTER TABLE chemical_stock 
ADD CONSTRAINT check_approval_stock_non_negative 
CHECK (approval_stock >= 0);

-- 5. Create a function to safely decrement approval_stock
CREATE OR REPLACE FUNCTION decrement_approval_stock(
    p_location_id INTEGER,
    p_chemical_id INTEGER,
    p_quantity NUMERIC
)
RETURNS BOOLEAN AS $$
DECLARE
    v_current_approval_stock NUMERIC;
BEGIN
    -- Get current approval stock
    SELECT approval_stock INTO v_current_approval_stock
    FROM chemical_stock
    WHERE location_id = p_location_id AND chemical_id = p_chemical_id
    FOR UPDATE;
    
    -- Check if enough stock
    IF v_current_approval_stock IS NULL OR v_current_approval_stock < p_quantity THEN
        RETURN FALSE;
    END IF;
    
    -- Decrement approval stock
    UPDATE chemical_stock
    SET approval_stock = approval_stock - p_quantity,
        last_updated = NOW()
    WHERE location_id = p_location_id AND chemical_id = p_chemical_id;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- 6. Create a function to reconcile stocks (for admin use)
CREATE OR REPLACE FUNCTION reconcile_approval_stock(
    p_location_id INTEGER,
    p_chemical_id INTEGER
)
RETURNS VOID AS $$
BEGIN
    UPDATE chemical_stock
    SET approval_stock = current_stock,
        last_updated = NOW()
    WHERE location_id = p_location_id AND chemical_id = p_chemical_id;
END;
$$ LANGUAGE plpgsql;

-- Summary: This migration adds dual stock tracking for Head Office.
-- HO Executive approves against approval_stock.
-- HO Central Store Keeper issues against current_stock.
-- This prevents over-commitment when multiple requisitions are pending.
