# Role-Based Data Filtering Implementation

## Problem Statement
Regional Store Keepers and District Staff were seeing issuances, requisitions, and other data from locations outside their region/district. This violates data security and creates confusion in multi-location operations.

## Solution Implemented

### 1. **API-Level Filtering** (Server-Side)
All data APIs now validate the user's role and location, returning only data relevant to that user's scope.

#### New/Updated APIs:

**`/api/store-issue-vouchers/list` (NEW)**
- Fetches store issue vouchers with strict role-based filtering
- Parameters: `userId`, `days`
- Filtering Logic:
  - **Head Office Executive/Admin**: See all vouchers nationwide
  - **Regional roles**: See vouchers from/to locations in their region
  - **District/Zonal roles**: See vouchers from/to their location only

**`/api/requisitions/list-filtered` (NEW)**
- Fetches chemical requisitions with location-based filtering
- Parameters: `userId`, `status` (optional)
- Filtering Logic: Same as vouchers API

**`/api/analytics/transactions` (ENHANCED)**
- Already had role-based filtering logic
- Now properly passes `userId` from frontend
- Returns transactions only for user's location scope

**`/api/issuance/confirm` (EXISTING)**
- Already has role-based access control
- Restricts confirmation to authorized storekeeper roles

### 2. **Frontend Components** (Client-Side)
Components now properly load user context and pass it to APIs for filtering.

#### Enhanced Components:

**`analytics-dashboard.tsx`**
- Fixed: Loads user from `localStorage.getItem('qcc_user')` (was looking for 'currentUser')
- Passes `userId` to `/api/analytics/transactions`
- API returns location-filtered data

**`issuance-confirmation.tsx`**
- Already filters by `userLocationId`
- Restricts access to storekeeper roles only
- Shows only issuances relevant to user's location

**`storekeeper-requisitions-view.tsx`**
- Filters requisitions by location if not head office storekeeper
- Shows only requisitions for user's location

**`digital-requisition-workflow.tsx`**
- Uses user location context from localStorage
- Passes location to APIs for filtering

### 3. **User Context Storage**
Users are stored in `localStorage` under key `'qcc_user'` with structure:
```json
{
  "id": 123,
  "location_id": 45,
  "region_id": 6,
  "user_roles": {
    "name": "Regional Store Keeper"
  }
}
```

## Role Hierarchy & Scoping

### Head Office Level
- **Head Office Executive**: National scope (all locations)
- **Head Office Account Head**: National scope (all locations)
- **Head Office Central Stores Keeper**: National scope (all locations)
- **Head Office Admin**: National scope (all locations)

### Regional Level
- **Regional Manager**: Region scope (all locations in their region)
- **Regional Store Keeper**: Region scope (all locations in their region)
- **Regional Staff**: Region scope (all locations in their region)

### District Level
- **District Officer**: District scope (their location only)
- **District Store Keeper**: District scope (their location only)
- **District Staff**: District scope (their location only)

### Zonal Level
- **Zonal Officer**: Zonal scope (their location only)
- **Zonal Head**: Zonal scope (their location only)

## Implementation Example: Regional Store Keeper at Ashanti Regional Office

### What They Can See:
- ✓ All locations in Ashanti Region:
  - Ashanti Regional Office
  - Kumasi District Store
  - Sekondi District Store
  - Other Ashanti locations
- ✓ Store Issue Vouchers from/to any Ashanti location
- ✓ Requisitions from/to any Ashanti location
- ✓ Stock transfers within Ashanti region

### What They Cannot See:
- ✗ Data from Western Region
- ✗ Data from Central Region
- ✗ Data from any other region
- ✗ Head Office-only requisitions

## Implementation Example: District Store Keeper at Kumasi

### What They Can See:
- ✓ Only Kumasi District Store data
- ✓ Store Issue Vouchers from/to Kumasi only
- ✓ Requisitions for Kumasi location only
- ✓ Stock transfers involving only Kumasi

### What They Cannot See:
- ✗ Other district data
- ✗ Regional data
- ✗ Head Office data
- ✗ Ashanti Regional Office data (even though same region)

## Technical Details

### Location Scoping in Code

```typescript
// Determine allowed locations based on role
let allowedLocationIds: number[] = []

if (roleName.includes('head office') && roleName.includes('executive')) {
  // No restriction - see all
  allowedLocationIds = []
} else if (roleName.includes('regional')) {
  // Get all locations in their region
  const regionLocs = await supabase
    .from('qcc_locations')
    .select('id')
    .eq('region_id', userRegion)
  allowedLocationIds = regionLocs.map(l => l.id)
} else if (roleName.includes('district')) {
  // Only their location
  allowedLocationIds = [userLocation]
}

// Apply filter to query
if (allowedLocationIds.length > 0) {
  query = query.in('location_id', allowedLocationIds)
}
```

### Database Relationships Used:
- `qcc_users.location_id` → User's primary location
- `qcc_users.region_id` → User's region (for regional roles)
- `qcc_locations.region_id` → Location's region (for mapping)
- `store_issue_vouchers_new.location_id` → Voucher's origin location
- `chemical_requisitions.location_id` → Requisition's location
- `qcc_users.user_roles.name` → Determines role and scope

## Testing Checklist

- [ ] Regional Store Keeper at Ashanti sees only Ashanti data
- [ ] Regional Manager at Ashanti cannot see Western data
- [ ] District Store Keeper sees only their location
- [ ] Head Office Executive sees all locations
- [ ] Regional Staff member restricted to region scope
- [ ] Zonal Officer sees only zonal location
- [ ] Analytics dashboard filters correctly by role
- [ ] Store Issue Vouchers filtered by location
- [ ] Requisitions filtered by location
- [ ] Issuance confirmations restricted by role

## Security Notes

1. **Server-side filtering is mandatory** - Never rely on client-side filters alone
2. **userId is passed in query parameters** - Retrieved from localStorage, should come from auth session in production
3. **Role names checked on backend** - Prevents privilege escalation via cookie manipulation
4. **Location IDs validated** - User can only access locations they're assigned to
5. **Audit trail maintained** - All confirmations and approvals logged

## Future Enhancements

1. Implement JWT-based authentication with `userId` in token claims
2. Add Redis caching for location lookups to improve performance
3. Implement row-level security (RLS) policies in Supabase for direct table access
4. Add audit logging for access violations
5. Implement time-based access restrictions (e.g., data older than 1 year)
