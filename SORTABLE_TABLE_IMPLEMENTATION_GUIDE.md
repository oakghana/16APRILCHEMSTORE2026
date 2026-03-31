# Sortable Table Implementation Guide

## Overview

The `SortableTable` component provides a reusable, feature-rich table component with built-in sorting, filtering, searching, pagination, and mobile responsiveness. This guide explains how to use it across all modules and view pages in the CHEMSTORE application.

## Features

- **Column Sorting**: Click column headers to sort ascending/descending
- **Search**: Global search across all filterable columns
- **Pagination**: Automatic pagination with page navigation
- **Mobile Responsive**: Automatically converts to card view on mobile devices
- **Customizable**: Render functions for custom column formatting
- **Type-Safe**: Full TypeScript support with generic types

## Quick Start

### 1. Import the Component

```typescript
import { SortableTable, type SortableColumn } from "@/components/sortable-table"
```

### 2. Define Column Definitions

```typescript
const columns: SortableColumn<YourDataType>[] = [
  {
    key: "name",
    label: "Name",
    sortable: true,
    filterable: true,
  },
  {
    key: "email",
    label: "Email",
    sortable: true,
    render: (value) => <a href={`mailto:${value}`}>{value}</a>,
  },
  {
    key: "status",
    label: "Status",
    sortable: true,
    render: (value) => <Badge>{value}</Badge>,
  },
]
```

### 3. Use the Component

```typescript
<SortableTable
  columns={columns}
  data={yourData}
  title="Users"
  showSearch={true}
  searchPlaceholder="Search users..."
  pageSize={10}
  onRowClick={(row) => handleRowClick(row)}
/>
```

## Column Configuration

### SortableColumn Properties

```typescript
interface SortableColumn<T> {
  key: keyof T           // Required: data key
  label: string          // Required: column header label
  sortable?: boolean     // Optional: enable sorting (default: true)
  filterable?: boolean   // Optional: enable filtering in search
  render?: (value: any, row: T) => ReactNode  // Optional: custom render
  width?: string         // Optional: Tailwind width class
  className?: string     // Optional: additional CSS classes
}
```

## Component Props

```typescript
interface SortableTableProps<T> {
  columns: SortableColumn<T>[]
  data: T[]
  title?: string                 // Table title
  pageSize?: number              // Items per page (default: 10)
  onRowClick?: (row: T) => void  // Row click handler
  rowClassName?: (row: T) => string  // Custom row styling
  showSearch?: boolean           // Show search box (default: true)
  searchPlaceholder?: string     // Search box placeholder
  emptyMessage?: string          // "No data found" message
  striped?: boolean              // Alternating row colors (default: true)
}
```

## Usage Examples

### Example 1: User Management

```typescript
<SortableTable<User>
  columns={[
    { key: "full_name", label: "Name", sortable: true },
    { key: "email", label: "Email", sortable: true },
    { 
      key: "user_roles" as any,
      label: "Role",
      sortable: true,
      render: (value) => <Badge>{value?.name}</Badge>,
    },
    { key: "status", label: "Status", sortable: true },
  ]}
  data={users}
  title="User Management"
  pageSize={10}
/>
```

### Example 2: Chemical Inventory

```typescript
<SortableTable<Chemical>
  columns={[
    { key: "name", label: "Chemical Name", sortable: true },
    { key: "measurement_unit", label: "Unit", sortable: true },
    { 
      key: "stock_level",
      label: "Stock Level",
      sortable: true,
      render: (value) => <Badge variant={value > 100 ? "default" : "destructive"}>{value}</Badge>,
    },
    { key: "expiry_date", label: "Expiry", sortable: true },
  ]}
  data={chemicals}
  title="Chemical Inventory"
  onRowClick={(chemical) => showChemicalDetails(chemical)}
/>
```

### Example 3: Audit Logs

```typescript
<SortableTable<AuditLog>
  columns={[
    { 
      key: "created_at",
      label: "Date/Time",
      sortable: true,
      render: (value) => formatDateToDDMMYYYY(new Date(value)),
    },
    { key: "user_email", label: "User", sortable: true },
    { key: "action", label: "Action", sortable: true },
    { key: "description", label: "Description", sortable: true },
    { key: "severity", label: "Severity", sortable: true },
  ]}
  data={auditLogs}
  title="Audit Trail"
  pageSize={20}
/>
```

## Components to Update

The following components should be migrated to use `SortableTable`:

1. **user-management.tsx** ✅ DONE
2. **audit-trail-viewer.tsx**
3. **chemical-list.tsx**
4. **supplier-management.tsx**
5. **department-management.tsx**
6. **location-management.tsx**
7. **region-management.tsx**
8. **ledger-report.tsx**
9. **issuance-tracking.tsx**
10. **chemical-usage-tracker.tsx**
11. **custom-reports.tsx**
12. **transactions-table.tsx**
13. **keeper-usage-dashboard.tsx**
14. **storekeeper-requisitions-view.tsx**

## Design Patterns

### 1. Badge Rendering

```typescript
{
  key: "status",
  label: "Status",
  render: (value) => (
    <Badge variant={value === "active" ? "default" : "secondary"}>
      {value}
    </Badge>
  ),
}
```

### 2. Date Formatting

```typescript
{
  key: "created_at",
  label: "Created",
  render: (value) => formatDateToDDMMYYYY(new Date(value)),
}
```

### 3. Action Buttons

```typescript
<SortableTable
  ...
  onRowClick={(row) => {
    // Open detail modal or navigate to detail page
    setSelectedRow(row)
    setDetailDialogOpen(true)
  }}
/>
```

## Mobile Responsiveness

The SortableTable automatically:
- Shows a card view on mobile devices
- Displays column labels and values side-by-side
- Maintains sorting and pagination
- Shows touch-friendly buttons

## Accessibility

- Keyboard navigation supported
- Semantic HTML with proper ARIA roles
- Screen reader friendly column headers
- High contrast mode compatible

## Performance Considerations

- Sorting is handled on the client-side
- Search is debounced automatically
- Pagination reduces DOM nodes for large datasets
- Memoized components for optimization

## Best Practices

1. **Always provide sortable columns** for improved UX
2. **Use render functions** for complex data formatting
3. **Set appropriate page size** based on data volume (10-50 items per page)
4. **Include title** for table context
5. **Handle row clicks** to provide detail views
6. **Test on mobile** to ensure responsive layout works

## Troubleshooting

### Table not updating after data change
- Ensure data is passed as a new array reference, not mutated
- Check that component is properly memoized if needed

### Sorting not working for custom columns
- Ensure render function column has sortable data in the key field
- Test with simple data before adding render functions

### Mobile view not showing
- Check viewport width with browser dev tools
- Verify md: breakpoint is properly configured in Tailwind
