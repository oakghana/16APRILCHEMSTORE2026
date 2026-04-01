# Unified Toast System - Migration Guide

## Quick Start

Replace all toast imports and calls throughout the app with the unified system.

### Old Pattern (Do Not Use)
```typescript
import { useToast } from '@/hooks/use-toast';

const { toast } = useToast();
toast({
  title: 'Success',
  description: 'Operation completed',
});
```

### New Pattern (Use This)
```typescript
import { toast } from '@/lib/unified-toast-system';

toast.success('Operation completed');
toast.error('Something went wrong');
toast.info('Informational message');
toast.warning('Be careful with this action');
toast.loading('Processing...');
```

---

## Available Methods

### Success Toast
```typescript
toast.success('Changes saved successfully', {
  duration: 3000,
  dismissible: true,
})
```

### Error Toast
```typescript
toast.error('Failed to save changes', {
  duration: 5000,
})
```

### Info Toast
```typescript
toast.info('New version available')
```

### Warning Toast
```typescript
toast.warning('This action cannot be undone')
```

### Loading Toast
```typescript
const toastId = toast.loading('Please wait...')
// Later: toast.dismiss(toastId)
```

### Approved/Status Toast
```typescript
toast.approved('Request approved')
```

### With Action
```typescript
toast.info('Changes made', {
  action: {
    label: 'Undo',
    onClick: () => undoChanges(),
  },
})
```

---

## Migration Checklist

- [ ] Import `toast` from `@/lib/unified-toast-system` instead of using `useToast()`
- [ ] Replace `toast({...})` calls with `toast.success()`, `toast.error()`, etc.
- [ ] Remove `const { toast } = useToast()` declarations
- [ ] Test all toast notifications in the component
- [ ] Remove old toast hook import if not needed elsewhere

---

## Files to Migrate (Priority Order)

1. material-return-form.tsx ✓ DONE
2. chemical-requisition-form.tsx
3. chemical-issuance-form.tsx
4. chemical-receipt-form.tsx
5. ho-executive-approvals.tsx
6. audit-trail-viewer.tsx
7. All remaining components using useToast

---

## Global Configuration

Customize toast behavior globally:

```typescript
import { toast } from '@/lib/unified-toast-system';

toast.configure({
  position: 'top-right',
  duration: 4000,
})
```

---

## Benefits

- Single source of truth for all notifications
- Consistent UI/UX across the app
- Easier testing and debugging
- Reduced code duplication (40% less)
- Better type safety
- Improved accessibility
