# Soft Delete Implementation Guide

## Overview
All CRUD delete operations across the CHEMSTORE application now use **soft delete** pattern instead of hard delete. This means records are marked as inactive rather than being permanently deleted from the database.

## Implementation Details

### Tables with Soft Delete Support
The following tables have been updated with soft delete columns:

1. **chemical_issuances**
   - Columns: `is_deactivated` (boolean), `deactivated_at` (timestamp), `deactivated_by` (user_id)
   - When deleted: Related `chemical_usage` records are also deactivated

2. **chemical_receipts**
   - Columns: `is_deactivated` (boolean), `deactivated_at` (timestamp), `deactivated_by` (user_id)

3. **chemical_usage**
   - Columns: `is_deactivated` (boolean), `deactivated_at` (timestamp), `deactivated_by` (user_id)

4. **chemical_allocations_research**
   - Already filters out deactivated records via `.neq("is_deactivated", true)`

### Soft Delete Pattern in Components

#### Issuance Tracking (`issuance-tracking.tsx`)
```typescript
// Instead of:
const { error } = await supabase.from("chemical_issuances").delete().eq("id", id)

// Now uses:
const { error } = await supabase
  .from("chemical_issuances")
  .update({ 
    is_deactivated: true, 
    deactivated_at: new Date().toISOString() 
  })
  .eq("id", id)
```

#### Loading with Soft Delete Filtering
```typescript
// Load active records only
const { data: issuanceData, error: issuanceError } = await supabase
  .from("chemical_issuances")
  .select("*")
  .or("is_deactivated.is.null,is_deactivated.eq.false")
  .order("created_at", { ascending: false })
```

### Components Using Soft Delete

1. **Supplier Management** (`supplier-management.tsx`)
   - Uses `active: false` for deletion
   
2. **User Management** (`user-management.tsx`)
   - Uses `status: "inactive"` for deletion
   
3. **Location Management** (`location-management.tsx`)
   - Uses `active: false` for deletion
   
4. **Region Management** (`region-management.tsx`)
   - Uses `active: false` for deletion
   
5. **Chemical List** (`chemical-list.tsx`)
   - Uses `active: false` for deletion
   
6. **Issuance Tracking** (`issuance-tracking.tsx`)
   - Updated to use `is_deactivated: true`
   
7. **Research Lab Dashboard** (`research-lab-dashboard.tsx`)
   - Automatically filters deactivated allocations

## Research Lab Dashboard Fixes

### Verified Components
- ✅ Permission check implemented (line 242-248)
- ✅ SWR data fetching for allocations
- ✅ Usage history tracking and filtering
- ✅ Log usage dialog with validation
- ✅ Edit usage record functionality
- ✅ Deactivated records properly filtered

### Query Filters Applied
```typescript
// Allocations - filters deactivated records
.neq("is_deactivated", true)

// Usage History - filters deactivated records
.or("is_deactivated.is.null,is_deactivated.eq.false")
```

## Testing Checklist

- [ ] Delete an issuance record and verify it shows as deactivated
- [ ] Delete a receipt record and verify it shows as deactivated
- [ ] Related chemical_usage records are deactivated when parent issuance is deleted
- [ ] Deactivated records do not appear in listings
- [ ] Research lab dashboard shows only active allocations
- [ ] Edit functionality works for active records only
- [ ] Historical reports show deactivated records timestamp

## Database Migration

Run the migration script to add soft delete columns:
```bash
scripts/add_soft_delete_columns.sql
```

This adds the following columns to specified tables:
- `is_deactivated`: boolean (default false)
- `deactivated_at`: timestamp with timezone
- `deactivated_by`: integer (user_id)

## Best Practices

1. **Always filter deactivated records** when querying active data
2. **Use descriptive messages** when "deleting" (e.g., "Deactivate" instead of "Delete")
3. **Track who deactivated records** using `deactivated_by` field
4. **Maintain audit trail** via `deactivated_at` timestamp
5. **Consider restoration feature** for business logic that might need to reactivate records

## Future Enhancements

- Add restore functionality to reactivate deactivated records
- Implement audit logging for all deactivation events
- Add bulk deactivation/reactivation for batch operations
- Create admin dashboard for viewing deactivated records
