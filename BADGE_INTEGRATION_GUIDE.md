/**
 * BADGE INTEGRATION GUIDE
 * How to use badge-utils.ts across all module views for better decision-making
 * 
 * This guide shows how to add decision-support badges to every module dashboard
 */

## Quick Integration Examples

### 1. Stock Status Badges (Chemical Dashboard)
```typescript
import { getStockBadge, formatBadgeForUI } from '@/lib/badge-utils'

// In your component:
const stockBadge = getStockBadge(chemical.current_stock, chemical.max_capacity)
const badgeUI = formatBadgeForUI(stockBadge, { showPercentage: true })

// Render:
<Badge className={`bg-${badgeUI.color}-100 text-${badgeUI.color}-800`}>
  {badgeUI.label}
</Badge>
```

### 2. Approval Queue Status (Approval Dashboard)
```typescript
import { getStatusBadgeWithContext, STATUS_BADGES } from '@/lib/badge-utils'

// For each pending requisition:
const daysPending = Math.floor(
  (Date.now() - new Date(req.created_at).getTime()) / (1000 * 60 * 60 * 24)
)
const badge = getStatusBadgeWithContext(req.status, daysPending, userRole)

// Show warning if overdue:
{badge.isOverdue && (
  <Alert variant="destructive">
    ⚠️ Request stuck in {badge.label} for {daysPending} days
  </Alert>
)}
```

### 3. Approver Workload Metrics (For Supervisors)
```typescript
import { getRoleApprovalMetrics, PERFORMANCE_BADGES } from '@/lib/badge-utils'

// Get metrics for each approver
const metrics = await getRoleApprovalMetrics(supabase, approverId, approverRole)

// Display:
<Card>
  <CardHeader>
    <CardTitle>{approverName} - Approval Status</CardTitle>
  </CardHeader>
  <CardContent>
    <div className="flex items-center gap-4">
      <div>
        <p className="text-sm text-gray-600">Pending Approvals</p>
        <p className="text-2xl font-bold">{metrics.pendingCount}</p>
      </div>
      <Badge className={`bg-${metrics.performanceBadge.color}-100`}>
        {metrics.performanceBadge.label}
      </Badge>
      {metrics.overdueCount > 0 && (
        <Alert>⏰ {metrics.overdueCount} overdue</Alert>
      )}
    </div>
  </CardContent>
</Card>
```

### 4. Location Stock Distribution (Regional Manager View)
```typescript
import { getLocationStockBadges } from '@/lib/badge-utils'

// Fetch for current location
const stockBadges = await getLocationStockBadges(supabase, locationId)

// Group by criticality:
const criticalItems = stockBadges.filter(s => s.badge.color === 'red')
const lowItems = stockBadges.filter(s => s.badge.color === 'orange')

// Display warning section:
{criticalItems.length > 0 && (
  <Alert variant="destructive" className="mb-4">
    ⚠️ {criticalItems.length} chemicals at critical stock levels
    {criticalItems.map(item => (
      <div key={item.chemicalName} className="text-sm mt-2">
        • {item.chemicalName}: {item.currentStock}/{item.capacity}
      </div>
    ))}
  </Alert>
)}
```

### 5. Access Control Visibility (All Views)
```typescript
import { getAccessBadges } from '@/lib/badge-utils'

// Get permissions for current user
const accessBadges = getAccessBadges(userRole, userLocation)

// Control UI visibility:
{accessBadges.approvals.visible ? (
  <TabsTrigger value="approvals">Approvals</TabsTrigger>
) : (
  <TabsTrigger value="approvals" disabled title="Not authorized">
    🔒 Approvals
  </TabsTrigger>
)}
```

## Module-by-Module Implementation Plan

### Chemical Dashboard
- Add stock level badge to each chemical list item
- Show critical stock alert section
- Add location-based stock comparison

### Approval Workflows
- Add status badge with days-in-status indicator
- Show approver bottleneck alert ("stuck for 4 days")
- Display pending count per approver
- Color-code by severity (red=critical, yellow=medium, green=ok)

### Regional Manager Dashboard
- Show approval metrics for all zone officers
- Display inter-zone transfer status badges
- Show regional stock distribution with critical alerts

### Zonal Officer Dashboard
- Show district-level requisitions with status badges
- Display inter-district transfer approvals with urgency
- Show zone stock distribution

### Store Keeper Dashboard
- Show pending issuances with urgency badges
- Display location stock levels with alerts
- Show inspection status badges

### User Management
- Show user access level badges
- Display role-based permission badges
- Highlight users with high-backlog badges

### Reports Module
- Add date-range filters with badge counts
- Show "Generated today" badges for fresh reports
- Color-code reports by relevance (how many approvals involved)

## Database Queries for Badge Data

### Pending approvals by role:
```sql
SELECT status, COUNT(*) as pending_count, 
  MIN(created_at) as oldest_request,
  EXTRACT(DAY FROM NOW() - MIN(created_at)) as days_pending
FROM chemical_requisitions
WHERE status LIKE 'pending_%' 
GROUP BY status
ORDER BY oldest_request;
```

### Stock levels below threshold:
```sql
SELECT chemicals.name, chemical_stock.current_stock, 
  chemical_stock.max_capacity,
  ROUND(100.0 * current_stock / max_capacity) as percentage
FROM chemical_stock
JOIN chemicals ON chemical_stock.chemical_id = chemicals.id
WHERE current_stock < (max_capacity * 0.25)
ORDER BY percentage;
```

### Approver workload:
```sql
SELECT 
  CASE 
    WHEN status = 'pending_ho_executive' THEN 'HO Executive'
    WHEN status = 'pending_zonal' THEN 'Zonal Officer'
    WHEN status = 'pending_regional' THEN 'Regional Manager'
  END as approver_role,
  COUNT(*) as pending_count,
  COUNT(CASE WHEN EXTRACT(DAY FROM NOW() - created_at) > 3 THEN 1 END) as overdue_count
FROM chemical_requisitions
GROUP BY status;
```

## Best Practices

1. ✅ **Cache badge data** - Fetch once on page load, refresh on action
2. ✅ **Use real-time updates** - Subscribe to requisition changes for live badge counts
3. ✅ **Color consistency** - Always use the same colors for same statuses across app
4. ✅ **Show context** - Include "days in status" or "% of capacity" with every badge
5. ✅ **Mobile responsive** - Show icons only on mobile, full labels on desktop
6. ✅ **Accessibility** - Don't rely on color alone, include text/icons
7. ✅ **Performance** - Load badges separately from main data to avoid blocking UI

## Export Integration

When exporting data, use the new serial-grouping feature:

```typescript
import { exportFullDataset } from '@/lib/export-utils'

// Group all entries with same serial together
await exportFullDataset(
  supabase,
  'chemical_issuances',
  ['requisition_number', 'chemical_name', 'quantity', 'issued_date', 'serial_number'],
  'csv',
  'issuances-by-serial',
  [], // no filters
  'serial_number' // Group by serial!
)
```

This ensures that when downloading files with duplicates (same serial), all entries with that serial are grouped together consecutively in the export.

## Testing the Integration

1. Check that all badges render without errors
2. Verify color coding matches STATUS_BADGES definitions
3. Test with real data - check overdue calculations
4. Verify location-based filtering works
5. Test export grouping with multiple serials
6. Check mobile responsiveness of badge displays

## Performance Tips

- Load badge counts asynchronously after main page
- Cache approval metrics for 5 minutes
- Use incremental search for filtering by status
- Debounce real-time updates (max 1 per second)
- Lazy-load badge images if using custom graphics
