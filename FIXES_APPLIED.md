## Fixes Completed

### 1. Fixed Stock Reports Database Error
**File**: `/app/api/reports/stock-data/route.ts`
- Removed the problematic location filter for `chemical_usage` table since it doesn't have a `location_id` column
- Now only applies location filtering to `chemical_receipts` (uses `location_id`) and `chemical_issuances` (uses `to_location_id`)
- Chemical usage data is related to issuances, so filtering through that relationship avoids the column-not-exists error

### 2. Made Staff Analytics Location-Based
**Files Modified**: 
- `/components/modern-staff-usage-dashboard.tsx`
- `/components/chemical-dashboard.tsx`

**Changes**:
- **Added role-based access control** to ModernStaffUsageDashboard component:
  - Users with EXE (Executive) or ACCT (Accounting) roles can see all staff and locations
  - All other roles can only see staff members from their own location
  - HOD (Head of Department) can see all staff as well
  
- **Restricted location filtering**:
  - Location dropdown is populated based on user role
  - Non-EXE/ACCT users only see their own location in the dropdown
  - Selected location automatically restricted to user's location for non-privileged users

- **Added staff visibility filter**:
  - New `canViewStaff()` function checks if current user should see a staff member
  - Enforced in both `matchDepartment()` and `matchLocation()` filters
  - All staff metrics calculations now respect this access control

- **Passed currentUser data**:
  - Updated chemical-dashboard to pass `currentUser={user}` prop to ModernStaffUsageDashboard
  - Component now receives and uses current user's role and location

### Result
- Stock Reports no longer errors on Usage Tracking report type
- Staff Analytics only shows staff from the user's location (unless they're EXE/ACCT/HOD)
- Other locations cannot see other location's staff members and metrics
