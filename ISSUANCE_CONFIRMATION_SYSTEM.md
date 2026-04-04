# Issuance Confirmation System Documentation

## Overview

The Issuance Confirmation System is a critical part of the CHEMSTORE application that enables users to confirm receipt of chemicals issued to them from various locations. This system ensures accurate stock tracking and maintains an auditable history of all chemical issuances and confirmations.

## Key Features

### 1. **Confirmation Tabs Across User Dashboards**

All user dashboards that interact with chemical issuance now include a dedicated "Confirmations" tab:

- **Staff Users**: Can confirm chemicals issued to them
- **District Store Keepers**: Can confirm inter-location transfers
- **Regional Store Keepers**: Can confirm chemicals sent to their region
- **Head Office Central Keeper**: Can confirm issuances to HO locations

### 2. **Component Integration**

The `IssuanceConfirmation` component is dynamically imported and integrated into the main `ChemicalDashboard`:

```typescript
const IssuanceConfirmation = dynamic(
  () => import("@/components/issuance-confirmation").then(mod => ({ default: mod.IssuanceConfirmation })),
  { loading: LoadingFallback, ssr: false }
)
```

### 3. **Tab Visibility Rules**

#### Staff Users (Head Office Staff, Regional Staff, District Staff)
- Tab: `confirmations`
- Access: YES
- Can view and confirm chemicals issued to them

#### Keepers (Store Keepers at all levels)
- Tab: `confirmations`
- Access: YES (excluding HO Executive and HO Account Head)
- Can view and confirm inter-location transfers

#### HO Executive & HO Account Head
- Tab: `confirmations`
- Access: NO
- Can only view issuances in read-only mode

#### Other Roles
- Tab: `confirmations`
- Access: Based on role and permissions

## User Interface

### Main Section
- **Title**: "Issuance Confirmations"
- **Subtitle**: "Confirm or reject chemicals issued to you"
- **Refresh Button**: Updates pending and confirmed issuances in real-time

### Alert Section
- Displays count of pending confirmations
- Alert style: Amber/warning background
- Quick visual indicator of pending actions

### Tab Navigation

#### 1. **Pending Tab**
- Shows issuances awaiting confirmation
- Displays count badge with pending items
- **Available Actions**: Confirm or Reject
- **Key Fields Displayed**:
  - Chemical name
  - Quantity
  - Unit
  - Requisition number
  - From location
  - To location
  - Issued by
  - Issue date
  - Total value

#### 2. **Sent Tab**
- Shows chemicals issued by current user
- Used for tracking outbound issuances
- **No Actions Available**: Read-only view
- **Key Fields Displayed**:
  - Chemical name
  - Quantity
  - Issued to user
  - Issue date
  - Confirmation status

#### 3. **Confirmed Tab**
- Shows successfully confirmed issuances
- Maintains history of completed confirmations
- **No Actions Available**: Read-only view
- **Key Fields Displayed**:
  - All pending tab fields
  - Confirmation status: "Confirmed"

#### 4. **Rejected Tab**
- Shows rejected issuances (when feature is fully implemented)
- Displays rejection reasons
- **Key Fields Displayed**:
  - All pending tab fields
  - Rejection reason
  - Rejection status

## Core Workflows

### Workflow 1: Confirming an Issuance

**Steps**:
1. User navigates to "Confirmations" tab
2. Reviews pending issuances in the "Pending" tab
3. Clicks "Confirm" button on the desired issuance
4. Confirmation dialog appears showing:
   - Chemical name
   - Quantity
   - From location
   - Requisition number
   - Warning about stock updates
5. User clicks "Confirm Receipt"
6. System performs:
   - Updates `chemical_issuances.confirmed` to `true`
   - Transfers stock from sender location to receiver location
   - Updates `chemical_requisitions.status` to "inactive"
   - Creates notification for issuer
   - Shows success toast message

**Result**: Issuance moves from "Pending" to "Confirmed" tab

### Workflow 2: Rejecting an Issuance

**Steps**:
1. User navigates to "Confirmations" tab
2. Reviews pending issuances in the "Pending" tab
3. Clicks "Reject" button on the issuance to reject
4. Rejection dialog appears with fields:
   - Chemical details preview
   - Reason for rejection (required textarea)
5. User enters reason and clicks "Reject Issuance"
6. System performs:
   - Records rejection reason
   - Updates issuance status
   - Notifies issuer of rejection
   - Shows success toast message

**Result**: Issuance moves to "Rejected" tab with reason displayed

### Workflow 3: Tracking Sent Issuances

**Steps**:
1. User navigates to "Confirmations" tab
2. Clicks "Sent" tab
3. Views all issuances they have issued
4. Can see confirmation status of each issuance
5. Monitors when recipients confirm receipt

**Result**: Users can track the status of chemicals they've sent

## Database Schema

### Primary Table: `chemical_issuances`

```sql
Column Name              | Type      | Purpose
------------------------+-----------+--------------------------------
id                       | integer   | Unique identifier
confirmed                | boolean   | Confirmation status
chemical_id              | integer   | Reference to chemical
issued_by                | integer   | User who issued
issued_to                | integer   | User receiving
from_location_id         | integer   | Source location
to_location_id           | integer   | Destination location
number_of_units          | integer   | Quantity issued
unit_price               | numeric   | Price per unit
total_cost               | numeric   | Total value
purpose                  | text      | Reason for issuance
issuance_date            | date      | Date of issuance
requisition_number       | varchar   | Reference requisition
batch_number             | varchar   | Batch number
created_at               | timestamp | Record creation time
updated_at               | timestamp | Record update time
```

### Related Tables

**`chemical_requisitions`**
- Updated with `status = 'inactive'` upon confirmation
- Linked via `requisition_number`

**`authorization_notifications`**
- Stores confirmation notifications
- Notifies issuer when receipt is confirmed
- Fields: `user_id`, `title`, `description`, `type`, `related_issuance_id`

**`chemical_stock`**
- Updated when confirmation is completed
- `current_stock` adjusted for both locations
- Sender location: stock decreased
- Receiver location: stock increased

## API Endpoints & Functions

### Stock Transfer Function

**Location**: `lib/stock-transaction-processor.ts`

**Function**: `transferStock()`

```typescript
transferStock(
  chemical_id: string,
  from_location_id: string,
  to_location_id: string,
  units: number,
  user_id: string,
  issuance_id: string
): Promise<{ success: boolean; previous_stock: number; new_stock: number; error?: string }>
```

**Parameters**:
- `chemical_id`: The chemical being transferred
- `from_location_id`: Source location
- `to_location_id`: Destination location
- `units`: Quantity to transfer
- `user_id`: User performing the transfer
- `issuance_id`: Reference issuance

**Returns**:
- `success`: Operation status
- `previous_stock`: Stock level before transfer
- `new_stock`: Stock level after transfer
- `error`: Error message if operation failed

## Permission & Role-Based Access

### Who Can See Confirmations Tab?

```
Role                           | Can Access? | Can Confirm? | Can Reject?
-------------------------------|-------------|-------------|----------
Head Office Staff              | YES         | YES         | YES
Regional Staff                 | YES         | YES         | YES
District Staff                 | YES         | YES         | YES
District Store Keeper          | YES         | YES         | YES
Regional Store Keeper          | YES         | YES         | YES
Head Office Central Keeper     | YES         | YES         | YES
Head Office Executive          | NO          | NO          | NO
Head Office Account Head       | NO          | NO          | NO
Admin                          | YES         | YES         | YES
Audit Department               | NO          | NO          | NO
Procurement Department         | NO          | NO          | NO
Security Officer               | NO          | NO          | NO
User Department                | NO          | NO          | NO
Zonal Officer                  | NO          | NO          | NO
District Officer               | NO          | NO          | NO
Regional Manager               | NO          | NO          | NO
HOD                            | NO          | NO          | NO
```

## Data Flow Diagram

```
1. Issuance Creation
   ├─ User creates issuance via Issuance tab
   ├─ Chemical_issuances.confirmed = false
   └─ Notification sent to receiver

2. Confirmation Request
   ├─ Receiver navigates to Confirmations tab
   ├─ Sees pending issuances
   └─ Selects to confirm or reject

3. Confirmation Action
   ├─ Confirmation:
   │  ├─ Update chemical_issuances.confirmed = true
   │  ├─ Transfer stock (from_location ↔ to_location)
   │  ├─ Update chemical_requisitions.status = 'inactive'
   │  ├─ Create notification for issuer
   │  └─ Success toast shown
   └─ Rejection:
      ├─ Record rejection reason
      ├─ Create notification for issuer
      └─ Success toast shown

4. History Tracking
   ├─ Confirmed issuances in "Confirmed" tab
   ├─ Rejected issuances in "Rejected" tab
   └─ Audit trail maintained
```

## Notifications

### Confirmation Notification

**Trigger**: When receiver confirms an issuance

**Notification Content**:
```
Type: issuance_confirmed
Title: "Issuance Confirmed"
Description: "{Receiver Name} confirmed receipt of {Quantity} {Unit} of {Chemical Name}"
Related Issuance: ID of the issuance
```

**Recipient**: Original issuer (user who sent the chemical)

### Rejection Notification

**Trigger**: When receiver rejects an issuance

**Notification Content**:
```
Type: issuance_rejected (when implemented)
Title: "Issuance Rejected"
Description: "{Receiver Name} rejected {Quantity} {Unit} of {Chemical Name}. Reason: {Rejection Reason}"
Related Issuance: ID of the issuance
```

**Recipient**: Original issuer (user who sent the chemical)

## Error Handling

### Common Errors & Resolutions

**Error 1: Stock Transfer Failure**
- **Cause**: Insufficient stock in source location
- **Resolution**: Non-blocking error; confirmation still records but logs warning
- **Message**: "Stock transfer failed" logged in console

**Error 2: Missing User Data**
- **Cause**: User not authenticated or location_id not set
- **Resolution**: Prevents confirmation action
- **Message**: "Error: Missing required data for confirmation"

**Error 3: Database Update Failure**
- **Cause**: Permission denied or RLS policy violation
- **Resolution**: Toast error displayed
- **Message**: "Failed to confirm issuance"

**Error 4: Notification Failure**
- **Cause**: Notification service unavailable
- **Resolution**: Non-blocking; confirmation still succeeds
- **Message**: "Notification error (non-blocking)" logged

## Testing Scenarios

### Test 1: Basic Confirmation
1. Create issuance from Location A to Location B
2. Login as Location B user
3. Navigate to Confirmations tab
4. Confirm issuance
5. Verify: Stock transferred, status updated, notification sent

### Test 2: Multi-Location Confirmation
1. Create issuances to multiple locations
2. Each location confirms in sequence
3. Verify: All confirmations tracked correctly

### Test 3: Permission Isolation
1. Create issuance for restricted user
2. Verify: User cannot access without permission
3. Verify: Only authorized roles can confirm

### Test 4: Error Handling
1. Attempt confirmation with insufficient stock
2. Verify: Error logged but confirmation recorded
3. Attempt confirmation without auth
4. Verify: Error message displayed

## Best Practices

### For System Administrators

1. **Regular Audits**: Review confirmation history monthly
2. **Permission Review**: Ensure roles have correct access levels
3. **Performance**: Monitor database query performance on large datasets
4. **Backup**: Regular backups of issuance and confirmation data

### For End Users

1. **Timely Confirmation**: Confirm issuances within 24 hours
2. **Detail Review**: Check all fields before confirming
3. **Rejection Clarity**: Provide detailed rejection reasons
4. **Documentation**: Keep records of all confirmations

### For Developers

1. **Error Handling**: Always wrap stock transfers in try-catch
2. **Logging**: Log all confirmation actions for debugging
3. **Testing**: Test with various user roles and permissions
4. **Performance**: Use pagination for large issuance lists

## Future Enhancements

1. **Batch Confirmations**: Ability to confirm multiple issuances at once
2. **Scheduled Reminders**: Auto-reminder for unconfirmed issuances after X days
3. **Audit Reports**: Generate PDF reports of confirmation history
4. **Mobile Optimization**: Enhanced mobile UI for on-field confirmations
5. **Barcode Scanning**: Scan chemical barcodes during confirmation
6. **Photo Evidence**: Attach photos during confirmation
7. **Digital Signatures**: Require digital signature for confirmation
8. **Approval Workflows**: Multi-level approval before confirmation
9. **Partial Confirmation**: Confirm partial quantities if damaged/missing items
10. **Return Management**: Integrated returns workflow with confirmations

## Troubleshooting

### Issue: Confirmations Tab Not Visible

**Solution**:
1. Verify user role has permission
2. Check role_permissions table
3. Confirm user.location_id is set
4. Verify issuances exist with to_location matching user location

### Issue: Confirmation Takes Too Long

**Solution**:
1. Check database performance
2. Verify stock_transaction_processor performance
3. Monitor API response times
4. Check network latency

### Issue: Stock Not Updating After Confirmation

**Solution**:
1. Verify chemical_stock table has entries for both locations
2. Check for RLS policy violations
3. Review stock transfer logs
4. Verify to_location_id is valid

## Support & Contact

For issues or questions:
1. Check this documentation
2. Review debug logs in browser console
3. Contact system administrator
4. Submit bug report with:
   - User role and location
   - Issuance ID and chemical name
   - Steps to reproduce
   - Expected vs actual behavior
   - Error messages or console logs
