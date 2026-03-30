# Store Keeper Requisitions View - Complete Feature Guide

## Overview
A comprehensive requisitions view system for store keepers with role-based access control, advanced pagination, and location-based filtering.

## Components Created

### 1. **StorekeeperRequisitionsView** (`components/storekeeper-requisitions-view.tsx`)
Main component providing dual-mode access for store keepers:

#### Location-Based Store Keeper
- Sees all chemical requisitions **at their assigned location**
- Views requisitions regardless of approval status
- Access to pending, submitted, and approved requisitions
- Can view full requisition details including items and approval trail
- Read-only access to requisition data

#### Head Office Store Keeper
- Sees all chemical requisitions **across all locations**
- Enterprise-wide visibility for stock and requisition management
- Read-only mode (cannot modify any data)
- Full approval status visibility across the system
- Access to real-time requisition data from all locations

### 2. **PaginationControls** (`components/pagination-controls.tsx`)
Reusable pagination component with:
- **4 pagination options**: 10, 100, 500, 1000 entries per page
- **Smart page navigation**: Shows first/last pages and nearby pages
- **Real-time entry info**: Displays "Showing X to Y of Z" 
- **Responsive design**: Works on all screen sizes
- **Easy integration**: Drop-in component for any data list

## Key Features

### Data Visibility

#### Store Keeper Scope
```
Location: User's assigned location
Permissions:
- ✓ View all requisitions at their location
- ✓ View pending approvals
- ✓ View approval history
- ✓ View requisition details
- ✗ Cannot modify requisitions
- ✗ Cannot approve/reject
```

#### Head Office Store Keeper Scope
```
Locations: All locations
Permissions:
- ✓ View all requisitions company-wide
- ✓ View location-based breakdown
- ✓ View all approval statuses
- ✓ View requisition details with full context
- ✗ Read-only (cannot make any changes)
- ✗ Cannot approve/reject (different role)
```

### Search & Filtering
- **Search by**: Requisition number, department, or purpose
- **Filter by status**: All, Submitted, Pending, Approved, Rejected
- **Real-time filtering**: Results update instantly
- **Pagination reset**: Auto-resets to page 1 on filter change

### Pagination Features

#### Entry Count Options
- **10 entries** - Quick overview, detail-focused
- **100 entries** - Daily operations
- **500 entries** - Weekly/monthly reviews
- **1000 entries** - Comprehensive reports

#### Smart Navigation
```
Page 1  2  3  ...  98  99  100
     └─────┘        └──────┘
  Current area    Jump to end
```

### Approval Trail Display
Shows complete approval history:
- ✓ HOD Approval (with date)
- ✓ Regional Manager Approval
- ✓ Executive Approval  
- ✓ Account Head Approval
- ✓ District Officer Approval
- ✓ District Store Keeper Approval

### Requisition Details Modal
Full-screen view showing:
- Requisition number and status
- Department and purpose
- Created date
- Complete approval trail with timestamps
- Associated notes

## Usage Examples

### Import Store Keeper View
```tsx
import { StorekeeperRequisitionsView } from '@/components/storekeeper-requisitions-view'

export default function StorekeeperPage() {
  return <StorekeeperRequisitionsView />
}
```

### Import Pagination Controls
```tsx
import { PaginationControls } from '@/components/pagination-controls'

// In your component
<PaginationControls
  currentPage={currentPage}
  totalPages={totalPages}
  itemsPerPage={itemsPerPage}
  totalItems={totalItems}
  startIdx={startIdx}
  endIdx={endIdx}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={setItemsPerPage}
/>
```

## Database Queries

### Fetch Requisitions for Location Store Keeper
```sql
SELECT * FROM chemical_requisitions
WHERE location_id = $1
ORDER BY created_at DESC
```

### Fetch All Requisitions (Head Office)
```sql
SELECT * FROM chemical_requisitions
ORDER BY created_at DESC
```

### Apply Status Filter
```sql
SELECT * FROM chemical_requisitions
WHERE location_id = $1
AND status = $2
ORDER BY created_at DESC
```

## Role Detection

The component automatically detects user type by:
1. Fetching `qcc_users` record
2. Getting associated `user_roles`
3. Checking if role name includes both "head office" and "store"
4. Setting appropriate access level

```tsx
// Location store keeper
isHeadOfficeStorekeeper = false
→ See only location_id = user's location

// Head office store keeper  
isHeadOfficeStorekeeper = true
→ See all locations
→ Read-only indication shown
```

## Responsive Design

- **Desktop**: Full table with all columns
- **Tablet**: Table with horizontal scroll
- **Mobile**: Optimized layout with essential info

## Performance Considerations

- Data fetched once on component mount
- Re-fetches only when filters/user changes
- Pagination handled client-side for smooth UX
- Efficient search filtering on requisition array

## Security & Permissions

- Only authenticated users can access
- Location-based row-level security enforced
- Head office users in read-only mode
- No destructive actions available in this view
- All operations logged (via existing audit system)

## Integration Points

### Dashboard Integration
Add to main dashboard:
```tsx
<Tabs>
  <TabsList>
    <TabsTrigger value="my-location">My Location</TabsTrigger>
  </TabsList>
  <TabsContent value="my-location">
    <StorekeeperRequisitionsView />
  </TabsContent>
</Tabs>
```

### Multi-View Setup
Show different views based on role:
```tsx
if (isHeadOfficeStorekeeper) {
  return <StorekeeperRequisitionsView /> // Read-only all locations
} else if (isLocationStorekeeper) {
  return <StorekeeperRequisitionsView /> // Location-scoped
} else {
  return <RequisitonWorkflow /> // Other roles
}
```

## Future Enhancements

- Export to CSV/PDF with pagination info
- Advanced filtering (date range, approver, etc.)
- Batch operations for store keepers
- Stock level indicators alongside requisitions
- Approval workflow actions for appropriate roles
- Real-time notifications for new requisitions
