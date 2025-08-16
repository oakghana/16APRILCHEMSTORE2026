-- Populate QCC Users Database with Login Credentials
-- This script inserts users with their login credentials for testing

-- Insert users with their credentials and roles
INSERT INTO qcc_users (
    id, email, password_hash, first_name, last_name, phone, 
    role_id, location_id, department, is_active, created_at
) VALUES 
-- Admin Users
(
    gen_random_uuid(),
    'admin@qcc.gov.gh',
    crypt('admin123', gen_salt('bf')), -- Bcrypt hash for 'admin123'
    'System',
    'Administrator',
    '+233244000001',
    (SELECT id FROM user_roles WHERE role_name = 'Admin'),
    (SELECT id FROM qcc_locations WHERE name = 'Head Office - Accra'),
    'Administration',
    true,
    NOW()
),

-- Head Office Central Stores Keeper
(
    gen_random_uuid(),
    'kwame.asante@qcc.gov.gh',
    crypt('keeper123', gen_salt('bf')), -- Bcrypt hash for 'keeper123'
    'Kwame',
    'Asante',
    '+233244000002',
    (SELECT id FROM user_roles WHERE role_name = 'Head Office Central Stores Keeper'),
    (SELECT id FROM qcc_locations WHERE name = 'Head Office - Accra'),
    'Central Stores',
    true,
    NOW()
),

-- Regional Store Keeper
(
    gen_random_uuid(),
    'ama.osei@qcc.gov.gh',
    crypt('regional123', gen_salt('bf')), -- Bcrypt hash for 'regional123'
    'Ama',
    'Osei',
    '+233244000003',
    (SELECT id FROM user_roles WHERE role_name = 'Regional Store Keeper'),
    (SELECT id FROM qcc_locations WHERE name = 'Ashanti Regional Office - Kumasi'),
    'Regional Stores',
    true,
    NOW()
),

-- District Store Keeper
(
    gen_random_uuid(),
    'kofi.mensah@qcc.gov.gh',
    crypt('district123', gen_salt('bf')), -- Bcrypt hash for 'district123'
    'Kofi',
    'Mensah',
    '+233244000004',
    (SELECT id FROM user_roles WHERE role_name = 'District Store Keeper'),
    (SELECT id FROM qcc_locations WHERE name = 'Tema District Office'),
    'District Stores',
    true,
    NOW()
),

-- Additional Head Office Staff
(
    gen_random_uuid(),
    'akosua.boateng@qcc.gov.gh',
    crypt('staff123', gen_salt('bf')),
    'Akosua',
    'Boateng',
    '+233244000005',
    (SELECT id FROM user_roles WHERE role_name = 'Head Office Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Head Office - Accra'),
    'Quality Control',
    true,
    NOW()
),

(
    gen_random_uuid(),
    'yaw.opoku@qcc.gov.gh',
    crypt('staff123', gen_salt('bf')),
    'Yaw',
    'Opoku',
    '+233244000006',
    (SELECT id FROM user_roles WHERE role_name = 'Head Office Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Head Office - Accra'),
    'Procurement',
    true,
    NOW()
),

-- Regional Staff
(
    gen_random_uuid(),
    'efua.adjei@qcc.gov.gh',
    crypt('regional123', gen_salt('bf')),
    'Efua',
    'Adjei',
    '+233244000007',
    (SELECT id FROM user_roles WHERE role_name = 'Regional Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Greater Accra Regional Office'),
    'Regional Operations',
    true,
    NOW()
),

(
    gen_random_uuid(),
    'kwaku.owusu@qcc.gov.gh',
    crypt('regional123', gen_salt('bf')),
    'Kwaku',
    'Owusu',
    '+233244000008',
    (SELECT id FROM user_roles WHERE role_name = 'Regional Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Northern Regional Office - Tamale'),
    'Regional Operations',
    true,
    NOW()
),

(
    gen_random_uuid(),
    'abena.asare@qcc.gov.gh',
    crypt('regional123', gen_salt('bf')),
    'Abena',
    'Asare',
    '+233244000009',
    (SELECT id FROM user_roles WHERE role_name = 'Regional Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Western Regional Office - Takoradi'),
    'Regional Operations',
    true,
    NOW()
),

-- District Staff
(
    gen_random_uuid(),
    'kwesi.appiah@qcc.gov.gh',
    crypt('district123', gen_salt('bf')),
    'Kwesi',
    'Appiah',
    '+233244000010',
    (SELECT id FROM user_roles WHERE role_name = 'District Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Kumasi District Office'),
    'District Operations',
    true,
    NOW()
),

(
    gen_random_uuid(),
    'adwoa.frimpong@qcc.gov.gh',
    crypt('district123', gen_salt('bf')),
    'Adwoa',
    'Frimpong',
    '+233244000011',
    (SELECT id FROM user_roles WHERE role_name = 'District Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Cape Coast District Office'),
    'District Operations',
    true,
    NOW()
),

(
    gen_random_uuid(),
    'kojo.darko@qcc.gov.gh',
    crypt('district123', gen_salt('bf')),
    'Kojo',
    'Darko',
    '+233244000012',
    (SELECT id FROM user_roles WHERE role_name = 'District Staff'),
    (SELECT id FROM qcc_locations WHERE name = 'Ho District Office'),
    'District Operations',
    true,
    NOW()
),

-- Additional Regional Store Keeper
(
    gen_random_uuid(),
    'akua.nyong@qcc.gov.gh',
    crypt('keeper123', gen_salt('bf')),
    'Akua',
    'Nyong',
    '+233244000013',
    (SELECT id FROM user_roles WHERE role_name = 'Regional Store Keeper'),
    (SELECT id FROM qcc_locations WHERE name = 'Upper East Regional Office - Bolgatanga'),
    'Regional Stores',
    true,
    NOW()
),

-- Additional District Store Keeper
(
    gen_random_uuid(),
    'kwame.tetteh@qcc.gov.gh',
    crypt('keeper123', gen_salt('bf')),
    'Kwame',
    'Tetteh',
    '+233244000014',
    (SELECT id FROM user_roles WHERE role_name = 'District Store Keeper'),
    (SELECT id FROM qcc_locations WHERE name = 'Sunyani District Office'),
    'District Stores',
    true,
    NOW()
);

-- Update user statistics
UPDATE user_roles SET 
    description = CASE 
        WHEN role_name = 'Admin' THEN 'Full system access and user management'
        WHEN role_name = 'Head Office Central Stores Keeper' THEN 'Manage central chemical inventory and distribution'
        WHEN role_name = 'Regional Store Keeper' THEN 'Manage regional chemical stores and transfers'
        WHEN role_name = 'District Store Keeper' THEN 'Manage district-level chemical inventory'
        WHEN role_name = 'Head Office Staff' THEN 'Access to reports and limited chemical data'
        WHEN role_name = 'Regional Staff' THEN 'Regional-level access to chemical information'
        WHEN role_name = 'District Staff' THEN 'District-level read-only access'
    END;

-- Create user activity log
INSERT INTO user_activity_logs (user_id, action, details, created_at)
SELECT 
    id,
    'account_created',
    'User account created with initial credentials',
    NOW()
FROM qcc_users;
