# Quick Reference - System Status & Access

## 🎯 How to Access Features

### Audit Logs
**Who Can Access**: Admin, Security Officer
**How to Access**:
1. Login to dashboard
2. Look for "Audit Logs" tab in main navigation
3. Use filters to search by:
   - Date range
   - Severity (INFO, WARNING, ERROR, CRITICAL)
   - User
   - Action type
4. Click any log to see detailed view with before/after values

**What Gets Logged**:
- User logins/logouts
- Chemical additions/updates/deletions
- Transfer requests/approvals/executions
- Requisition submissions/approvals
- Zone/region/location changes
- Batch inspection activities
- File exports and downloads

### Zone Management
**Who Can Access**: Admin only
**How to Access**:
1. Login as Admin
2. Go to main dashboard
3. Click "Zones" tab in Admin section
4. Options:
   - **Create Zone**: Click "Create Zone" button
   - **Assign Districts**: Click "Assign Districts" on any zone
   - **Edit Zone**: Click edit icon on zone row
   - **Delete Zone**: Click delete icon on zone row (districts auto-unassigned)

**Workflow**:
1. Create zone (zone_name, zone_code, optional region)
2. Assign unassigned districts to zone
3. System tracks zone → district → staff relationships

### Transfer Workflows
**District Level**:
1. District Officer creates transfer request
2. System routes to Zonal Officer for approval
3. Once approved, routes to District Officer for execution
4. District Officer confirms stock movement

**Regional Level**:
1. Regional Manager creates transfer request
2. System routes to HO Executive for approval
3. Once approved, routes to Regional SK for execution
4. Regional SK confirms stock movement

---

## 📊 Role Matrix - What Each Role Can Do

| Role | Audit Logs | Zones | Initiate Transfer | Approve | Execute |
|------|-----------|-------|-------------------|---------|---------|
| **Admin** | ✅ View | ✅ Manage | ✅ Yes | ✅ Yes | ✅ Yes |
| **Security Officer** | ✅ View | ❌ No | ❌ No | ❌ No | ❌ No |
| **District Officer** | ❌ No | ❌ No | ✅ Yes | ✅ Approve if Zonal | ✅ Execute own |
| **Zonal Officer** | ❌ No | ❌ No | ❌ No | ✅ Intra-zone | ❌ No |
| **Regional Manager** | ❌ No | ❌ No | ✅ Yes | ✅ Inter-zone | ❌ No |
| **Regional SK** | ❌ No | ❌ No | ❌ No | ❌ No | ✅ Regional |
| **HO Executive** | ❌ No | ❌ No | ❌ No | ✅ Regional | ✅ HO-level |
| **HO Central SK** | ❌ No | ❌ No | ❌ No | ❌ No | ❌ No |

---

## 🔧 Common Tasks

### How to View Audit Log Details
1. Navigate to Audit Logs
2. Locate the log entry you want to examine
3. Click the log row or "View Details" button
4. Dialog opens showing:
   - User info (email, role, location)
   - Action description
   - Table affected
   - Record ID
   - Old values (before change)
   - New values (after change)
   - Timestamp
   - IP address & user agent

### How to Filter Audit Logs
1. Click "Filters" button (if not visible)
2. Set date range (start date, end date)
3. Select severity level (optional)
4. Enter search term (searches action, description)
5. Select user (optional)
6. Click "Apply Filters"
7. Results update automatically

### How to Export Audit Logs
1. Navigate to Audit Logs
2. Apply filters if needed
3. Click "Export" button (usually top right)
4. Choose format (CSV or Excel)
5. File downloads to your computer

### How to Create a Zone
1. Login as Admin
2. Navigate to Zones tab
3. Click "Create Zone" button
4. Fill in:
   - Zone Name (required) - e.g., "Northern Zone"
   - Zone Code (required) - e.g., "NZ" (2-10 chars)
   - Region (optional) - select from dropdown
   - Description (optional) - notes about zone
5. Click "Create Zone"
6. Zone now appears in zones list

### How to Assign Districts to Zone
1. In Zones list, click zone row
2. Click "Assign Districts" button/icon
3. Dialog opens showing unassigned districts
4. Click checkbox next to districts to assign
5. Click "Assign X District(s)"
6. Confirmation message appears
7. Districts now show in zone's district count

---

## ❌ Issues & Solutions

### Issue: "Audit Logs tab not visible"
**Solution**:
- Verify you're logged in as Admin or Security Officer
- Hard refresh browser (Ctrl+Shift+R)
- Clear browser cache
- Check console for errors (F12)

### Issue: "Cannot create/edit zones"
**Solution**:
- Verify you're logged in as Admin
- Ensure zone name and code are filled
- Zone code must be unique (try different code)
- Check console for error details

### Issue: "Cannot assign districts to zone"
**Solution**:
- Verify districts are in "unassigned" state (zone_id is NULL)
- Verify you selected at least one district
- Try refreshing zones list first
- Check for soft-deleted districts

### Issue: "Transfer workflow shows wrong approver"
**Solution**:
- Verify user role is correct (check user profile)
- Verify zone assignment is correct for district-level transfers
- For regional transfers, verify regional manager role
- Clear browser cache and refresh

---

## 📱 Navigation Tips

**To Access Audit Logs Quickly**:
- Admin: Main Dashboard → Audit Logs tab
- Security Officer: Main Dashboard → Audit Logs tab

**To Access Zone Management Quickly**:
- Admin: Main Dashboard → Zones tab (in Admin section)

**To Check Transfer Status**:
- Go to "Transfers" tab
- View pending approvals or execution queue
- Track request from initiation to completion

---

## 🆘 When Something Goes Wrong

### Step 1: Check Permissions
- Verify your role in user profile
- Confirm you're on correct page for your role
- Check if feature is restricted to specific roles

### Step 2: Clear Cache & Refresh
```
1. Press Ctrl+Shift+Delete (Windows) or Cmd+Shift+Delete (Mac)
2. Select "All Time" and "All types"
3. Click "Clear"
4. Reload page (F5 or Cmd+R)
```

### Step 3: Check Browser Console
```
1. Press F12 to open Developer Tools
2. Click "Console" tab
3. Look for red error messages
4. Note error details
5. Report error with full text
```

### Step 4: Verify Settings
```
1. Click settings (top right)
2. Check "Vars" section
3. Verify:
   - SUPABASE_URL is set
   - SUPABASE_ANON_KEY is set
   - Database connection is active
```

### Step 5: Contact Support
If issue persists:
- Note exact steps to reproduce
- Include error messages from console
- Include your user role and location
- Include timestamp of when issue occurred

---

## ✅ System Health Indicators

**System is working correctly if**:
- ✅ Audit Logs tab visible and has entries
- ✅ Can view audit log details with old/new values
- ✅ Zone creation works without errors
- ✅ Can assign districts to zones
- ✅ Transfer workflows route to correct approvers
- ✅ Zonal Officer sees district transfer approvals
- ✅ District Officer can execute approved transfers

**System may have issues if**:
- ❌ Audit Logs tab missing or empty
- ❌ Cannot create zones
- ❌ Cannot assign districts
- ❌ Transfers routed to wrong users
- ❌ Zonal Officer doesn't see approvals
- ❌ District Officer can't execute transfers
- ❌ Console shows repeated errors
