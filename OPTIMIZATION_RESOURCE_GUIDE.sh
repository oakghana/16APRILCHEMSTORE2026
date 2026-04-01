#!/bin/bash
# CHEMSTORE Optimization Plan - Resource Guide & Setup

## 📚 Documentation Files (Read in This Order)

# Start Here (5 min read)
open README_OPTIMIZATION.md

# Quick Start Guide (15 min read) - Copy-paste examples
open OPTIMIZATION_QUICK_START.md

# Technical Summary (20 min read) - Phase details
open OPTIMIZATION_IMPLEMENTATION_SUMMARY.md

# Best Practices Reference (ongoing) - Keep bookmarked
open lib/PERFORMANCE_GUIDELINES.ts

---

## 🔗 Key Files by Purpose

### Notifications & Toasts
File: lib/unified-toast-system.ts
Usage: All notifications in the app
Example:
  import { toast, crudToasts } from '@/lib/unified-toast-system'
  crudToasts.chemicalCreated('Name')
  toast.success('Done!')

### Data Tables
File: components/advanced-data-table.tsx
Usage: All table displays
Example:
  import { AdvancedDataTable } from '@/components/advanced-data-table'
  <AdvancedDataTable columns={cols} data={data} searchable sortable />

### Loading States
File: components/skeleton-loaders.tsx
Usage: While data is loading
Example:
  import { DashboardSkeleton } from '@/components/skeleton-loaders'
  return isLoading ? <DashboardSkeleton /> : <Dashboard />

### Loading Management
File: hooks/use-loading.ts
Usage: Manage async operations
Example:
  const { data, isLoading, execute, retry } = useLoading()
  await execute(() => fetchData())

### Performance Patterns
File: lib/PERFORMANCE_GUIDELINES.ts
Usage: Reference during code review
Guidelines: React.memo, useCallback, useMemo patterns

### Build Configuration
File: next.config.mjs
Usage: Bundle optimization, caching, security
Changes: Webpack splitting, SWC minification, cache headers

---

## 🎯 Quick Start Code Snippets

### 1. Using Unified Toast System
```typescript
import { toast, crudToasts, workflowToasts } from '@/lib/unified-toast-system'

// CRUD Operations
crudToasts.chemicalCreated('Glyphosate')
crudToasts.chemicalUpdateFailed('Network error')
crudToasts.stockAdded(100, 'Liters')

// Workflow States
workflowToasts.requisitionApproved('REQ-001')
workflowToasts.transferInitiated('Warehouse A', 'Warehouse B')

// Direct Toast Calls
toast.success('All changes saved')
toast.error('Failed to connect')
toast.loading('Processing...')

// Promise-based
await toast.promise(
  fetchData(),
  { loading: 'Loading...', success: 'Done!', error: 'Failed!' }
)
```

### 2. Using Advanced Data Table
```typescript
import { AdvancedDataTable } from '@/components/advanced-data-table'

const columns = [
  { key: 'name', label: 'Chemical Name', sortable: true },
  { key: 'quantity', label: 'Quantity', type: 'number', sortable: true },
  { key: 'status', label: 'Status', filterable: true },
]

<AdvancedDataTable
  columns={columns}
  data={chemicals}
  loading={isLoading}
  searchable
  sortable
  paginated
  pageSize={25}
  actions={[
    { label: 'Edit', onClick: editChemical },
    { label: 'Delete', onClick: deleteChemical, variant: 'destructive' }
  ]}
/>
```

### 3. Using Loading States
```typescript
import { useLoading } from '@/hooks/use-loading'
import { DashboardSkeleton } from '@/components/skeleton-loaders'

export function Dashboard() {
  const { data, isLoading, error, execute, retry } = useLoading()

  useEffect(() => {
    execute(() => fetchDashboardData())
  }, [])

  if (isLoading) return <DashboardSkeleton />
  if (error) return <ErrorDisplay error={error} onRetry={retry} />
  return <DashboardContent data={data} />
}
```

### 4. Optimizing Components with Memoization
```typescript
import { memo, useCallback, useMemo } from 'react'

export const ChemicalCard = memo(function ChemicalCard({
  chemical,
  onEdit,
  onDelete,
}) {
  // useCallback for stable event handler
  const handleEdit = useCallback(() => {
    onEdit(chemical)
  }, [chemical, onEdit])

  // useMemo for expensive calculation
  const totalValue = useMemo(() => {
    return chemical.quantity * chemical.unitPrice
  }, [chemical.quantity, chemical.unitPrice])

  return (
    <div>
      <h3>{chemical.name}</h3>
      <p>Total Value: {totalValue}</p>
      <button onClick={handleEdit}>Edit</button>
      <button onClick={() => onDelete(chemical.id)}>Delete</button>
    </div>
  )
})
```

---

## ✅ Code Review Checklist

When reviewing code, check for:

### Notifications
- [ ] Uses unified toast system (not old toast-notifications)
- [ ] Toast type matches situation (success/error/warning/info)
- [ ] Message is user-friendly and contextual

### Tables
- [ ] Uses AdvancedDataTable for new tables
- [ ] Has searchable prop if data is > 20 items
- [ ] Has sortable prop for numeric/text columns
- [ ] Has paginated prop if > 100 rows
- [ ] Shows loading state while fetching

### Loading States
- [ ] Has loading skeleton while fetching (not just empty)
- [ ] Uses appropriate skeleton component
- [ ] Has error state with retry button
- [ ] Async operations use useLoading hook

### Performance
- [ ] Child components are memoized if passed props change frequently
- [ ] Event handlers use useCallback if passed to memoized children
- [ ] Expensive calculations use useMemo
- [ ] No inline object/array props: pass them down or useMemo
- [ ] Uses next/image for all images
- [ ] No console.log() in production code

### Code Quality
- [ ] No prop drilling (pass directly or use context)
- [ ] Reusable logic in custom hooks
- [ ] Clear component naming and JSDoc comments
- [ ] TypeScript types for all props
- [ ] No duplicate code (consolidate to utils/hooks)

---

## 📊 Bundle Analysis

To check bundle size:

```bash
# Method 1: Next.js built-in analysis
npm run build

# Check .next/static/chunks for bundle sizes
du -sh .next/static/chunks

# Method 2: Bundle analyzer (if installed)
npm run analyze

# Method 3: Manual inspection
npm ls
npm ls react sonner date-fns
```

---

## 🚀 Performance Monitoring

### Local Development
- Open Chrome DevTools → Performance tab
- Record user interaction
- Look for yellow/red bars (long tasks)
- Check React DevTools Profiler for component renders

### Production Monitoring
1. **Core Web Vitals**
   - LCP: < 2.5s
   - FID: < 100ms
   - CLS: < 0.1

2. **Custom Metrics**
   - Table render time
   - API response time
   - Toast queue depth
   - Build size

3. **Tools**
   - Vercel Analytics
   - Google PageSpeed Insights
   - WebVitals extension

---

## 🔧 Common Tasks

### Adding a New Table
```typescript
import { AdvancedDataTable } from '@/components/advanced-data-table'

// Define columns
const columns = [
  { key: 'id', label: 'ID', sortable: true },
  { key: 'name', label: 'Name', searchable: true },
]

// Render table
<AdvancedDataTable
  columns={columns}
  data={items}
  loading={isLoading}
  searchable
  sortable
  paginated
/>
```

### Adding a New Toast Type
```typescript
// In lib/unified-toast-system.ts, add to appropriate category:
export const myToasts = {
  operationSuccess: () =>
    toast.success('Custom operation succeeded'),
  operationFailed: (error?: string) =>
    toast.error(error || 'Custom operation failed'),
}
```

### Optimizing a Slow Component
1. Open React DevTools Profiler
2. Record component rendering
3. Identify which props cause re-renders
4. Add React.memo around child components
5. Add useCallback for event handlers
6. Add useMemo for derived data
7. Re-profile to verify improvement

---

## 📞 Troubleshooting

### Toast Not Showing
- Check import path (should be unified-toast-system)
- Verify Sonner Toaster is in layout
- Check browser console for errors

### Table Running Slow
- Check data size (virtualize if > 1000 rows)
- Check if search/sort/filter are debounced
- Add React.memo to custom render functions
- Profile with React DevTools Profiler

### Bundle Size Growing
- Check for duplicate dependencies: npm ls
- Remove unused imports: grep -r "from '" src
- Use bundle analyzer: npm run analyze
- Consider lazy loading heavy components

### Performance Regression
- Compare bundle sizes between builds
- Check for new dependencies
- Profile with DevTools Profiler
- Review recent commits for unnecessary re-renders

---

## 📚 Additional Resources

- Next.js Docs: https://nextjs.org/docs
- React Performance: https://react.dev/learn/rendering-lists
- Web Vitals: https://web.dev/vitals/
- Sonner Toasts: https://sonner.emilkowal.ski/
- Vercel Analytics: https://vercel.com/analytics

---

## 🎓 Learning Path

1. **Start** (15 min)
   - Read README_OPTIMIZATION.md
   - Scan OPTIMIZATION_QUICK_START.md

2. **Explore** (30 min)
   - Review PERFORMANCE_GUIDELINES.ts
   - Check OPTIMIZATION_IMPLEMENTATION_SUMMARY.md

3. **Practice** (1-2 hours)
   - Use toast system in new code
   - Use AdvancedDataTable for a new feature
   - Apply memo/useCallback patterns

4. **Master** (ongoing)
   - Profile components regularly
   - Monitor bundle size
   - Review PRs with optimization checklist
   - Share learnings with team

---

**Happy optimizing!** 🚀

For questions, refer to the documentation files or check component JSDoc comments.
