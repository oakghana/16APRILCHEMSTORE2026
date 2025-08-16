-- Create chemical assignments for staff users
INSERT INTO chemical_assignments (user_id, chemical_id, assigned_by, assigned_date, active)
SELECT 
    u.id as user_id,
    c.id as chemical_id,
    1 as assigned_by, -- Assuming admin user ID is 1
    CURRENT_DATE as assigned_date,
    true as active
FROM qcc_users u
CROSS JOIN chemicals c
WHERE u.role_id IN (
    SELECT id FROM user_roles 
    WHERE name IN ('Head Office Staff', 'Regional Staff', 'District Staff')
)
AND c.active = true
ON CONFLICT DO NOTHING;

-- Add more stock data for testing
INSERT INTO chemical_stock (chemical_id, location_id, current_stock, minimum_stock, maximum_stock, unit_price, last_updated)
VALUES 
    (1, 1, 150, 30, 300, 12.50, NOW()), -- Glyphosate at QCC Central Stores
    (2, 1, 80, 20, 200, 15.75, NOW()),  -- 2,4-D Amine at QCC Central Stores
    (3, 2, 120, 25, 250, 18.90, NOW()), -- Cypermethrin at Kumasi Regional
    (4, 3, 90, 15, 180, 22.40, NOW()),  -- Mancozeb at Takoradi Regional
    (1, 4, 200, 40, 400, 12.50, NOW()), -- Glyphosate at Tamale District
    (3, 5, 110, 20, 220, 18.90, NOW())  -- Cypermethrin at Koforidua District
ON CONFLICT (chemical_id, location_id) DO UPDATE SET
    current_stock = EXCLUDED.current_stock,
    minimum_stock = EXCLUDED.minimum_stock,
    maximum_stock = EXCLUDED.maximum_stock,
    unit_price = EXCLUDED.unit_price,
    last_updated = NOW();

-- Update existing stock record
UPDATE chemical_stock 
SET current_stock = 125, minimum_stock = 25, maximum_stock = 250, unit_price = 8.75
WHERE chemical_id = 5 AND location_id = 4;
