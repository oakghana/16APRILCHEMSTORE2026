-- Update user_roles table with specific RBAC permissions
UPDATE user_roles SET permissions = '{
  "chemicals": {"create": true, "read": true, "update": true, "delete": true},
  "users": {"create": true, "read": true, "update": true, "delete": true},
  "roles": {"create": true, "read": true, "update": true, "delete": true},
  "suppliers": {"create": true, "read": true, "update": true, "delete": true},
  "unit_types": {"create": true, "read": true, "update": true, "delete": true},
  "container_types": {"create": true, "read": true, "update": true, "delete": true},
  "audit_trail": {"read": true},
  "expiry_dashboard": {"read": true},
  "stock_dashboard": {"read": true},
  "scope": "global"
}' WHERE name = 'Admin';

UPDATE user_roles SET permissions = '{
  "chemicals": {"create": true, "read": true, "update": "own", "delete": "own"},
  "issuances": {"create": true, "read": true, "update": "own", "delete": "own"},
  "receipts": {"create": true, "read": true, "update": "own", "delete": "own"},
  "stock": {"create": true, "read": true, "update": "own", "delete": "own"},
  "locations": {"read": true},
  "users": {"read": true},
  "suppliers": {"read": true},
  "reports": {"read": true},
  "scope": "global"
}' WHERE name = 'Head Office Central Stores Keeper';

UPDATE user_roles SET permissions = '{
  "chemicals": {"create": true, "read": "region", "update": "own", "delete": "own"},
  "issuances": {"create": true, "read": "region", "update": "own", "delete": "own"},
  "receipts": {"create": true, "read": "region", "update": "own", "delete": "own"},
  "stock": {"create": true, "read": "region", "update": "own", "delete": "own"},
  "locations": {"read": "region"},
  "users": {"read": "region"},
  "suppliers": {"read": true},
  "reports": {"read": "region"},
  "scope": "region"
}' WHERE name = 'Regional Store Keeper';

UPDATE user_roles SET permissions = '{
  "chemicals": {"create": true, "read": "district", "update": "own", "delete": "own"},
  "issuances": {"create": true, "read": "district", "update": "own", "delete": "own"},
  "receipts": {"create": true, "read": "district", "update": "own", "delete": "own"},
  "stock": {"create": true, "read": "district", "update": "own", "delete": "own"},
  "locations": {"read": "district"},
  "users": {"read": "district"},
  "suppliers": {"read": true},
  "reports": {"read": "district"},
  "scope": "district"
}' WHERE name = 'District Store Keeper';

UPDATE user_roles SET permissions = '{
  "chemicals": {"read": "assigned"},
  "stock": {"read": "head_office"},
  "issuances": {"read": "assigned"},
  "receipts": {"read": "assigned"},
  "scope": "assigned"
}' WHERE name = 'Head Office Staff';

UPDATE user_roles SET permissions = '{
  "chemicals": {"read": "assigned"},
  "stock": {"read": "regional"},
  "issuances": {"read": "assigned"},
  "receipts": {"read": "assigned"},
  "scope": "assigned"
}' WHERE name = 'Regional Staff';

UPDATE user_roles SET permissions = '{
  "chemicals": {"read": "assigned"},
  "stock": {"read": "district"},
  "issuances": {"read": "assigned"},
  "receipts": {"read": "assigned"},
  "scope": "assigned"
}' WHERE name = 'District Staff';

-- Create chemical assignments table for staff-level access
CREATE TABLE IF NOT EXISTS chemical_assignments (
  id SERIAL PRIMARY KEY,
  chemical_id INTEGER REFERENCES chemicals(id),
  user_id INTEGER REFERENCES qcc_users(id),
  assigned_by INTEGER REFERENCES qcc_users(id),
  assigned_date DATE DEFAULT CURRENT_DATE,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_user_id ON chemical_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_chemical_assignments_chemical_id ON chemical_assignments(chemical_id);
CREATE INDEX IF NOT EXISTS idx_qcc_users_role_location ON qcc_users(role_id, location_id, region_id);

-- Add RLS policies for row-level security
ALTER TABLE chemicals ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_issuances ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chemical_stock ENABLE ROW LEVEL SECURITY;

-- Create function to get user hierarchy
CREATE OR REPLACE FUNCTION get_user_locations(user_id INTEGER)
RETURNS TABLE(location_id INTEGER) AS $$
DECLARE
  user_role TEXT;
  user_location_id INTEGER;
  user_region_id INTEGER;
BEGIN
  SELECT ur.name, qu.location_id, qu.region_id 
  INTO user_role, user_location_id, user_region_id
  FROM qcc_users qu
  JOIN user_roles ur ON qu.role_id = ur.id
  WHERE qu.id = user_id;

  IF user_role = 'Admin' OR user_role = 'Head Office Central Stores Keeper' THEN
    -- Global access
    RETURN QUERY SELECT ql.id FROM qcc_locations ql;
  ELSIF user_role = 'Regional Store Keeper' THEN
    -- Regional access
    RETURN QUERY SELECT ql.id FROM qcc_locations ql WHERE ql.region_id = user_region_id;
  ELSIF user_role = 'District Store Keeper' THEN
    -- District access
    RETURN QUERY SELECT ql.id FROM qcc_locations ql WHERE ql.id = user_location_id OR ql.parent_location_id = user_location_id;
  ELSE
    -- Staff level - only assigned chemicals
    RETURN QUERY SELECT DISTINCT cr.location_id FROM chemical_receipts cr
    JOIN chemical_assignments ca ON cr.chemical_id = ca.chemical_id
    WHERE ca.user_id = user_id AND ca.active = true;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
