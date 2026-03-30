# Store Keeper View - Integration Guide

## Quick Start

### Step 1: Add Component Import
Import the store keeper requisitions view in your dashboard or main page:

```tsx
import { StorekeeperRequisitionsView } from '@/components/storekeeper-requisitions-view'
import { PaginationControls } from '@/components/pagination-controls'
```

### Step 2: Add Route (Optional)
Create a new page for store keepers:

```tsx
// app/storekeeper/requisitions/page.tsx
import { StorekeeperRequisitionsView } from '@/components/storekeeper-requisitions-view'

export const metadata = {
  title: 'Chemical Requisitions - Store Keeper View',
  description: 'View all chemical requisitions at your location',
}

export default function StorekeeperRequisitionsPage() {
  return (
    <div className="container mx-auto py-6">
      <StorekeeperRequisitionsView />
    </div>
  )
}
```

### Step 3: Add to Dashboard Tabs (if using tabs layout)
```tsx
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StorekeeperRequisitionsView } from '@/components/storekeeper-requisitions-view'

export function ChemicalDashboard() {
  return (
    <Tabs defaultValue="requisitions" className="w-full">
      <TabsList>
        <TabsTrigger value="requisitions">Requisitions</TabsTrigger>
        <TabsTrigger value="approvals">Approvals</TabsTrigger>
        <TabsTrigger value="inventory">Inventory</TabsTrigger>
      </TabsList>
      
      <TabsContent value="requisitions" className="mt-4">
        <StorekeeperRequisitionsView />
      </TabsContent>
      
      {/* Other tabs... */}
    </Tabs>
  )
}
```

### Step 4: Role-Based Rendering
Show the store keeper view based on user role:

```tsx
import { useAuth } from '@/lib/auth'
import { StorekeeperRequisitionsView } from '@/components/storekeeper-requisitions-view'
import { DigitalRequisitionWorkflow } from '@/components/digital-requisition-workflow'

export function DashboardContent() {
  const { user } = useAuth()
  const [userRole, setUserRole] = useState<string | null>(null)
  
  useEffect(() => {
    const fetchUserRole = async () => {
      if (!user?.id) return
      const supabase = createClient()
      const { data } = await supabase
        .from('qcc_users')
        .select('user_roles(name)')
        .eq('id', user.id)
        .single()
      
      setUserRole(data?.user_roles?.name)
    }
    
    fetchUserRole()
  }, [user?.id])
  
  // Show store keeper view for store keepers
  if (userRole?.toLowerCase().includes('store keeper')) {
    return <StorekeeperRequisitionsView />
  }
  
  // Show workflow for other roles
  return <DigitalRequisitionWorkflow />
}
```

## Component Props

### StorekeeperRequisitionsView
No props required - component is self-contained and fetches:
- Current user information
- User location
- User role (to determine access level)
- Requisitions (filtered by role/location)

```tsx
<StorekeeperRequisitionsView />
```

### PaginationControls
All props are required:

```tsx
<PaginationControls
  currentPage={1}              // Current page number
  totalPages={10}              // Total number of pages
  itemsPerPage={10}            // Items shown per page
  totalItems={98}              // Total items in dataset
  startIdx={0}                 // Start index of current page items
  endIdx={10}                  // End index of current page items
  onPageChange={(page) => {}}  // Callback when page changes
  onItemsPerPageChange={(items) => {}} // Callback when items per page changes
/>
```

## Features Summary

### Search & Filter
- Search by requisition number, department, or purpose
- Filter by status (submitted, pending, approved, rejected)
- Real-time results
- Auto-reset to page 1 on filter change

### Pagination Options
- 10 entries per page
- 100 entries per page
- 500 entries per page
- 1000 entries per page

### Data Display
- Requisition number and department
- Purpose and status
- Approval chain status
- Creation date
- View full details button

### Access Levels

#### Location Store Keeper
- Sees only requisitions at their assigned location
- Views all statuses (pending, submitted, approved)
- Cannot modify requisitions
- Read-only access

#### Head Office Store Keeper
- Sees requisitions from all locations
- Views all statuses across company
- Cannot modify requisitions
- Read-only access with clear indication

## Customization

### Change Items Per Page Options
Edit `ITEMS_PER_PAGE_OPTIONS` in `storekeeper-requisitions-view.tsx`:

```tsx
const ITEMS_PER_PAGE_OPTIONS = [10, 50, 100, 250, 500, 1000]
```

### Modify Table Columns
Edit the `Table` component in the render section:

```tsx
<TableHeader>
  <TableRow>
    <TableHead>Requisition #</TableHead>
    <TableHead>Department</TableHead>
    {/* Add/remove columns as needed */}
  </TableRow>
</TableHeader>
```

### Change Status Colors
Update the `getStatusBadge` function:

```tsx
const getStatusBadge = (status: string) => {
  const statusMap: Record<string, string> = {
    'submitted': 'bg-blue-100 text-blue-800',
    'approved': 'bg-green-100 text-green-800',
    'custom-status': 'bg-purple-100 text-purple-800',
  }
  return statusMap[status?.toLowerCase()] || 'bg-gray-100 text-gray-800'
}
```

## Styling

### Using Tailwind CSS
All components use Tailwind CSS. Customize colors in your `globals.css` or override classes directly.

### Dark Mode
Components automatically support dark mode through shadcn/ui theming.

## Error Handling

The component includes error handling for:
- User fetch failures
- Requisition data fetch failures
- Role detection failures

Check browser console for detailed error logs.

## Performance Tips

1. **Pagination**: Use lower items per page (10-100) for initial load
2. **Search**: Implement debouncing for very large datasets
3. **Filtering**: Combine search + status filter for faster results
4. **Caching**: Consider client-side caching for frequently accessed data

## Testing

### Manual Testing Checklist
- [ ] Location store keeper sees only their location's requisitions
- [ ] Head office store keeper sees all requisitions
- [ ] Search filters work correctly
- [ ] Status filter works correctly
- [ ] Pagination works (all 4 page sizes)
- [ ] View details modal opens and shows correct data
- [ ] Pagination resets when filter changes
- [ ] Read-only mode is enforced

### Test Scenarios
```
Scenario 1: Location Store Keeper
- User logs in from Regional office
- Should see only Regional office requisitions
- Cannot see HQ or District requisitions

Scenario 2: Head Office Store Keeper
- User logs in from HQ
- Should see ALL location requisitions
- Read-only indicator visible
- Cannot modify any data

Scenario 3: Pagination
- Load 10 items per page
- Change to 100 items per page
- Navigate through pages
- Verify counts are correct

Scenario 4: Search & Filter
- Search for specific requisition number
- Filter by status
- Combine search + status filter
- Verify results are accurate
```

## Support

For issues or questions:
1. Check browser console for error messages
2. Review `STOREKEEPER_VIEW_FEATURES.md` for detailed documentation
3. Verify user roles and locations are properly configured in database
4. Check that `qcc_users` and `user_roles` tables have correct data
