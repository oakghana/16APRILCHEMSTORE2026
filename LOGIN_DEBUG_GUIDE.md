# Login Debugging Guide

## Issue
Users are unable to login with the error "An unexpected error occurred. Please try again."

## Root Cause Analysis

The login form catches exceptions but wasn't providing detailed error messages. I've added comprehensive logging to identify the exact failure point.

## Changes Made

### 1. Enhanced Error Logging in Login Form (`components/login-form.tsx`)
- Added console logs at each critical step:
  - Supabase client creation status
  - User database lookup results
  - Error codes and messages from failed queries
  - Password comparison details (length comparison)
- Improved error messages with specific reasons (e.g., "Your account has not been configured with a password")

### 2. Supabase Client Configuration Check (`lib/supabase/client.ts`)
- Added warning log if Supabase environment variables are not set
- Helps diagnose if the client is using mock/test mode

### 3. Password Validation
- Added validation to check if `password_hash` exists in user record
- Returns clear error if account hasn't been configured with a password

## Troubleshooting Steps

### To Debug the Login Issue:

1. **Open Browser Console (F12)** when attempting to login
2. **Look for logs starting with `[v0]`** - these will show:
   - Whether Supabase client was created successfully
   - The actual database error if user lookup failed
   - Password comparison results
   - Specific error codes from Supabase

3. **Check these specific scenarios:**
   - Is the user email in the database as `hgstore@qccgh.com`?
   - Does the user record have a `password_hash` value?
   - Is the stored password_hash exactly equal to "password"?
   - Is the user's status "active"?
   - Is `is_deactivated` false?

### Next Steps to Fix:

1. **Verify test data exists:**
   ```sql
   SELECT id, email, password_hash, status, is_deactivated 
   FROM qcc_users 
   WHERE email = 'hgstore@qccgh.com'
   ```

2. **If user doesn't exist, create test user** with proper password_hash

3. **Implement bcrypt hashing** (TODO):
   - Install: `pnpm add bcrypt`
   - Update password comparison to use `bcrypt.compare()`
   - Update OTP login to hash passwords

4. **Consider using Supabase Auth** instead of custom password management for better security

## Console Output Example

When debugging, you should see logs like:
```
[v0] Login attempt - Creating Supabase client
[v0] Supabase client created: OK
[v0] Starting password login for: hgstore@qccgh.com
[v0] User lookup result: {user: "found", error: null}
[v0] Comparing passwords - entered password length: 8
[v0] Database password_hash length: 8
```

Or if there's an error:
```
[v0] User lookup error: {code: "PGRST116", message: "no rows returned"}
```

