# Admin Permanent Delete Chemicals Feature

## Overview
Admins can now permanently delete chemicals from the system via the **Lookup Data Management** interface in the Admin Dashboard. This feature is designed specifically for removing chemical records that have no associated transaction data.

## Location
- Navigate to: **Admin Dashboard** → **Lookup Data Management** → **Chemicals Tab**

## How It Works

### UI Components
1. **Chemicals Tab** - Select the "Chemicals" tab in Lookup Data Management
2. **Delete Button** - Each chemical row now has a red "Delete" button (visible only in Chemicals tab)
3. **Confirmation Dialog** - Clicking delete shows a confirmation dialog with safety warnings

### Delete Process

#### Step 1: Click Delete Button
- Located in the "Actions" column on the right side of each chemical row
- Red icon to indicate destructive action

#### Step 2: Review Confirmation Dialog
The dialog shows:
- Chemical name being deleted
- Warning that action cannot be undone
- Safety checklist:
  - ✓ Ensure no active stock exists
  - ✓ Ensure no transactions exist
  - ✓ If records exist, deletion will be blocked
  - ✓ Consider deactivating instead

#### Step 3: Confirm Deletion
Click "Delete Permanently" to proceed or "Cancel" to abort

### Safety Checks

**Before deletion, the system checks for:**
1. Chemical receipts
2. Chemical issuances
3. Inventory stock records
4. Material return items
5. Inspection records
6. Inspection batch entries
7. Tally cards
8. Requisition items
9. Issuance items

**If any related records exist:**
- Deletion is blocked
- Error message shows exactly which record types prevent deletion
- Example: "Cannot delete: This chemical has related records (1 receipts, 1 stock)"
- Suggestion: Deactivate the chemical instead

### Toast Notifications

**Success:** `"[Chemical Name]" permanently deleted from system.`

**Error (with records):** `Cannot delete: This chemical has related records (X receipts, Y stock). Deactivate instead.`

**Error (foreign key):** `Cannot delete: This chemical has related transaction records.`

**Error (general):** `Failed to delete: [error message]`

## Implementation Details

### Files Modified
- `components/database-backup.tsx`
  - Updated table header to show "Actions" column
  - Added delete button UI (conditional on `selectedLookupTable === "chemicals"`)
  - Added confirmation dialog with AlertDialog component
  - Added `handlePermanentDeleteChemical()` function with comprehensive safety checks

### Function: `handlePermanentDeleteChemical()`
```typescript
const handlePermanentDeleteChemical = async (item: LookupItem) => {
  // 1. Check all 9 related tables for records
  // 2. If any records found, block deletion with specific error
  // 3. If safe, delete from chemicals table
  // 4. Update local state
  // 5. Show toast notification
}
```

### Safety Checks Code
- Parallel queries to check all 9 tables simultaneously
- Count-only queries (no data transfer) for efficiency
- Explicit list of all possible related tables
- Fallback chain for error messages

### Delete Button Visibility
- Only shown when `selectedLookupTable === "chemicals"`
- Not shown for Users, Regions, Locations, Suppliers, or Roles
- Prevents accidental deletion of non-chemical data

## User Experience

### For HO Central Store Keeper
1. Only chemicals with no transactions can be deleted
2. If deletion is blocked, recommendation is to deactivate instead
3. Clear feedback on why deletion failed

### For Users/Regions/Locations/Suppliers/Roles
- Delete button is NOT shown for these tables
- Only toggle (activate/deactivate) available
- No permanent deletion risk for non-chemical lookup data

## Data Integrity

**Protected by:**
1. PostgreSQL foreign key constraints (double protection)
2. Application-level pre-delete checks
3. Explicit list of all related tables
4. User-friendly error messages
5. Confirmation dialog requirements

**What is NOT deleted:**
- User accounts (even if chemical owned by deleted user)
- Roles
- Sections
- Authentication data
- Any non-chemical system data

## Rollback Considerations

If a chemical is accidentally deleted:
1. Data is permanently removed from `chemicals` table
2. Related transaction records remain intact
3. To restore:
   - Option A: Restore from database backup
   - Option B: Contact IT for point-in-time recovery
   - Option C: Re-add the chemical manually

## Performance Notes

- Safety checks run in parallel (9 concurrent queries)
- Only count queries (head: true) for minimal data transfer
- Deletion is fast once safety checks pass
- Toast notifications provide immediate feedback

## Testing Checklist

- [ ] Delete chemical with no related records → Success
- [ ] Delete chemical with receipts → Blocked with error message
- [ ] Delete chemical with issuances → Blocked with error message
- [ ] Delete chemical with stock → Blocked with error message
- [ ] Delete button only shows in Chemicals tab → Verified
- [ ] Toast notifications display correctly → Verified
- [ ] Local state updates after deletion → Verified
- [ ] Dialog closes after successful deletion → Verified
- [ ] Can cancel delete operation → Verified

## Troubleshooting

### Delete Button Not Showing
- Check if "Chemicals" tab is selected
- Button should be in the "Actions" column on the right
- Visible only after lookup data is loaded

### Deletion Blocked: Related Records Error
- Chemical has associated transactions
- Deactivate the chemical instead using the toggle button
- If records should not exist, investigate database manually

### Toast Not Appearing
- Check browser console for errors
- Ensure Sonner toast library is loaded
- Verify component has access to `toast` hook

## Admin Notes

- Use this feature sparingly - deactivate is usually safer
- Always verify no active stock before deleting
- Check with storekeeper if unsure about transaction history
- Keep audit logs of deletions for compliance
