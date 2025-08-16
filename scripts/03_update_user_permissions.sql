-- Adding detailed permissions for each role in QCC CHEMSTORE
-- Update user roles with more detailed permissions

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": true},
  "chemicals": {"create": true, "read": true, "update": true, "delete": true},
  "issuance": {"create": true, "read": true, "update": true, "delete": true, "approve": true},
  "receipts": {"create": true, "read": true, "update": true, "delete": true},
  "stock": {"view": true, "adjust": true, "transfer": true},
  "reports": {"view": true, "export": true, "all_locations": true},
  "users": {"create": true, "read": true, "update": true, "delete": true},
  "settings": {"view": true, "update": true}
}' WHERE name = 'Admin';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": true},
  "chemicals": {"create": true, "read": true, "update": true, "delete": false},
  "issuance": {"create": true, "read": true, "update": true, "delete": false, "approve": true},
  "receipts": {"create": true, "read": true, "update": true, "delete": false},
  "stock": {"view": true, "adjust": true, "transfer": true},
  "reports": {"view": true, "export": true, "all_locations": true},
  "users": {"create": false, "read": true, "update": false, "delete": false}
}' WHERE name = 'Head Office Central Stores Keeper';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": true},
  "chemicals": {"create": false, "read": true, "update": false, "delete": false},
  "issuance": {"create": true, "read": true, "update": true, "delete": false, "approve": false},
  "receipts": {"create": true, "read": true, "update": true, "delete": false},
  "stock": {"view": true, "adjust": true, "transfer": false},
  "reports": {"view": true, "export": true, "all_locations": false},
  "users": {"create": false, "read": true, "update": false, "delete": false}
}' WHERE name = 'Regional Store Keeper';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": false},
  "chemicals": {"create": false, "read": true, "update": false, "delete": false},
  "issuance": {"create": true, "read": true, "update": false, "delete": false, "approve": false},
  "receipts": {"create": true, "read": true, "update": false, "delete": false},
  "stock": {"view": true, "adjust": false, "transfer": false},
  "reports": {"view": true, "export": false, "all_locations": false},
  "users": {"create": false, "read": false, "update": false, "delete": false}
}' WHERE name = 'District Store Keeper';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": false},
  "chemicals": {"create": false, "read": true, "update": false, "delete": false},
  "issuance": {"create": false, "read": true, "update": false, "delete": false, "approve": false},
  "receipts": {"create": false, "read": true, "update": false, "delete": false},
  "stock": {"view": true, "adjust": false, "transfer": false},
  "reports": {"view": true, "export": false, "all_locations": false},
  "users": {"create": false, "read": false, "update": false, "delete": false}
}' WHERE name = 'Head Office Staff';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": false},
  "chemicals": {"create": false, "read": true, "update": false, "delete": false},
  "issuance": {"create": false, "read": true, "update": false, "delete": false, "approve": false},
  "receipts": {"create": false, "read": true, "update": false, "delete": false},
  "stock": {"view": true, "adjust": false, "transfer": false},
  "reports": {"view": true, "export": false, "all_locations": false},
  "users": {"create": false, "read": false, "update": false, "delete": false}
}' WHERE name = 'Regional Staff';

UPDATE user_roles SET permissions = '{
  "dashboard": {"view": true, "analytics": false},
  "chemicals": {"create": false, "read": true, "update": false, "delete": false},
  "issuance": {"create": false, "read": true, "update": false, "delete": false, "approve": false},
  "receipts": {"create": false, "read": true, "update": false, "delete": false},
  "stock": {"view": true, "adjust": false, "transfer": false},
  "reports": {"view": true, "export": false, "all_locations": false},
  "users": {"create": false, "read": false, "update": false, "delete": false}
}' WHERE name = 'District Staff';
