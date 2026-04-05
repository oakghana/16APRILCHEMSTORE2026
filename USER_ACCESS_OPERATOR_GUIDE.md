# User Access Troubleshooting & Operator Guide

## Quick Reference: User Login Status Checks

### For Administrators

#### Check if User Can Login
```sql
SELECT 
  id, 
  email, 
  full_name, 
  status, 
  is_deactivated, 
  user_roles.name as role
FROM qcc_users
LEFT JOIN user_roles ON qcc_users.role_id = user_roles.id
WHERE email = 'exe@qccgh.com';

-- User CAN login if:
-- - status = 'active'
-- - is_deactivated = false (or NULL)
-- - role is assigned
```

#### Activate a User
```sql
UPDATE qcc_users 
SET status = 'active', is_deactivated = false, deactivated_at = NULL
WHERE email = 'user@example.com';
```

#### Deactivate a User
```sql
UPDATE qcc_users 
SET status = 'deactivated', is_deactivated = true, deactivated_at = NOW()
WHERE email = 'user@example.com';
```

#### Fix Status Inconsistency
```sql
-- For users with conflicting status/is_deactivated
UPDATE qcc_users 
SET status = 'active', is_deactivated = false
WHERE email = 'user@example.com';
```

---

## Inspector Confirmation Access Matrix

| User Status | is_deactivated | Has Inspector Role | Can Confirm? |
|-------------|----------------|--------------------|--------------|
| active | false | Yes | ✓ YES |
| active | true | Yes | ✗ NO |
| inactive | false | Yes | ✗ NO |
| deactivated | true | Yes | ✗ NO |
| active | false | No | ✗ NO |

---

## Common Issues & Solutions

### Issue: "Email not found or account is inactive"

**Check:**
```sql
SELECT * FROM qcc_users WHERE email = 'user@example.com';
```

**Look for:**
- Does user exist? (If not, create them)
- Is `status = 'active'`?
- Is `is_deactivated = false`?

**Fix:**
```sql
UPDATE qcc_users 
SET status = 'active', is_deactivated = false
WHERE email = 'user@example.com';
```

---

### Issue: "Your account has been deactivated"

**Check:**
```sql
SELECT is_deactivated, deactivated_at, deactivated_by 
FROM qcc_users 
WHERE email = 'user@example.com';
```

**Solutions:**
1. If account should be active:
   ```sql
   UPDATE qcc_users 
   SET is_deactivated = false, status = 'active', deactivated_at = NULL
   WHERE email = 'user@example.com';
   ```

2. If account should stay deactivated, user needs new account

---

### Issue: "Your account is not active"

**Check:**
```sql
SELECT status FROM qcc_users WHERE email = 'user@example.com';
```

**Status Values:**
- `'active'` ✓ User can login
- `'inactive'` ✗ User cannot login (check if intended)
- `'deactivated'` ✗ User is deactivated
- `NULL` ⚠ Legacy user, needs status set

**Fix:**
```sql
UPDATE qcc_users 
SET status = 'active'
WHERE email = 'user@example.com';
```

---

### Issue: Inspector Can't Confirm Batch Inspection

**Checklist:**
1. Is user logged in? → Check browser console
2. Is user active? 
   ```sql
   SELECT status, is_deactivated, user_roles.name 
   FROM qcc_users
   LEFT JOIN user_roles ON qcc_users.role_id = user_roles.id
   WHERE email = 'user@example.com';
   ```
3. Does user have inspector role? (Should include "Inspector" in role name)
4. Is inspection in correct state?

**Fix User Status:**
```sql
UPDATE qcc_users 
SET status = 'active', is_deactivated = false
WHERE email = 'inspector@example.com';
```

**Verify API Response:**
- Open browser DevTools (F12)
- Go to Network tab
- Click "Confirm Inspection"
- Check the API request/response
- Should see `{ success: true }`

---

## Role Names Reference

### Inspector Roles (Can Confirm Inspections)
- `Audit Inspector`
- `Procurement Inspector`
- `Security Inspector`
- `User Department Inspector`

### Other Roles (Cannot Confirm)
- Admin
- Head Office Central Stores Keeper
- Head Office Executive
- Regional Manager
- etc.

**Check User Role:**
```sql
SELECT user_roles.name, user_roles.id
FROM qcc_users
LEFT JOIN user_roles ON qcc_users.role_id = user_roles.id
WHERE email = 'user@example.com';
```

---

## Batch Inspection Confirmation Flow

### Normal Flow (✓ Works)
1. Inspector logs in ✓
2. Inspector navigates to Batch Inspection ✓
3. Inspector clicks "Confirm Inspection" ✓
4. API validates:
   - User is active? ✓
   - User has inspector role? ✓
   - Inspection exists? ✓
5. Confirmation recorded ✓
6. If all 4 departments confirmed → inspection marked complete ✓

### Blocked Flow (✗ Fails)
1. Inspector logs in ✓
2. Inspector navigates to Batch Inspection ✓
3. Inspector clicks "Confirm Inspection" ✗
   - Error: "Your account is not active"
   - Error: "Your account has been deactivated"
   - Error: "Only inspectors can confirm inspections"

**Fix:** Follow the checklist above for each error

---

## Database Schema: User Status Fields

### qcc_users Table
```sql
CREATE TABLE qcc_users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255),
  full_name VARCHAR(255),
  status VARCHAR(50),           -- 'active', 'inactive', 'deactivated', NULL
  is_deactivated BOOLEAN,       -- true/false (soft delete flag)
  deactivated_at TIMESTAMP,     -- When deactivated
  deactivated_by INTEGER,       -- Who deactivated
  last_login TIMESTAMP,         -- Last login attempt
  role_id INTEGER,              -- Link to user_roles
  location_id INTEGER,
  -- ... other fields
);
```

### Status Field Values
| Value | Meaning | Can Login? |
|-------|---------|-----------|
| 'active' | Active user | ✓ Yes |
| 'inactive' | Inactive but not deactivated | ✗ No |
| 'deactivated' | Account deactivated | ✗ No |
| NULL | Legacy user (needs migration) | ✗ No (treated as inactive) |

---

## Verification Script

Run this to check all user statuses:
```bash
# From project root
node scripts/verify-login-access.mjs
```

Output will show:
- ✓ Users who CAN login
- ✗ Users who CANNOT login
- Summary of all user statuses

---

## Emergency Access Restoration

If multiple users can't login:

### Step 1: Check Database
```sql
SELECT COUNT(*) FROM qcc_users WHERE status != 'active';
```

### Step 2: Activate All Users
```sql
UPDATE qcc_users 
SET status = 'active', is_deactivated = false
WHERE status IS NULL OR status = 'inactive';
```

### Step 3: Verify
```sql
SELECT COUNT(*) FROM qcc_users WHERE status = 'active';
-- Should match total active users
```

### Step 4: Specific User Fix
```sql
UPDATE qcc_users 
SET status = 'active', is_deactivated = false
WHERE email = 'exe@qccgh.com';
```

---

## Audit Trail: Who Made Changes

View deactivation history:
```sql
SELECT 
  id,
  email,
  is_deactivated,
  deactivated_at,
  deactivated_by,
  qcc_users_deactivated_by.full_name as deactivated_by_name
FROM qcc_users
LEFT JOIN qcc_users AS qcc_users_deactivated_by 
  ON qcc_users.deactivated_by = qcc_users_deactivated_by.id
WHERE is_deactivated = true
ORDER BY deactivated_at DESC;
```

---

## Quick Command Reference

### Find User
```sql
SELECT * FROM qcc_users WHERE email = 'exe@qccgh.com';
```

### Activate User
```sql
UPDATE qcc_users SET status='active', is_deactivated=false WHERE email='exe@qccgh.com';
```

### Deactivate User
```sql
UPDATE qcc_users SET status='deactivated', is_deactivated=true, deactivated_at=NOW() WHERE email='exe@qccgh.com';
```

### Check Inspector Status
```sql
SELECT e.email, e.status, e.is_deactivated, r.name 
FROM qcc_users e
LEFT JOIN user_roles r ON e.role_id = r.id
WHERE r.name LIKE '%Inspector%' ORDER BY r.name;
```

### Activate All Inspectors
```sql
UPDATE qcc_users SET status='active', is_deactivated=false 
WHERE role_id IN (SELECT id FROM user_roles WHERE name LIKE '%Inspector%');
```

---

## Performance Notes

- User status checks happen at **login time**
- No caching - changes apply immediately
- Inspector confirmation checks happen **at API call time**
- Database queries are indexed on email and status

---

## Security Notes

- Deactivated users cannot login
- Deactivated users cannot confirm inspections
- Status changes are logged in deactivated_by field
- No audit log table yet - consider adding for production

---

Last Updated: April 5, 2026
Version: 1.0
