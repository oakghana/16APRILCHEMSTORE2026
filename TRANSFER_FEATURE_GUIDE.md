# Transfer Tab Feature - Regional Manager & District Officer

## Overview
A dedicated **Transfer** tab has been added to the CHEMSTORE dashboard for Regional Managers and District Officers to initiate and manage stock transfer requests within their respective regions and districts.

## Feature Details

### Who Can Access
1. **Regional Managers** - Can initiate regional stock transfers via `RegionalStockTransfer` component
2. **District Officers** - Can initiate district transfers via `StockTransfer` component  
3. **District Store Keepers** - Can initiate district transfers via `StockTransfer` component

### Tab Location & Visibility

#### District Officer Tab Placement
```
Transfers (NEW) | Approvals | Approval Workflow | Requisitions
```
- Transfer tab appears first, making it easily accessible
- Follows the workflow: Create Transfer → Request Approval → Track Status

#### Regional Manager Tab Placement  
```
... Other Tabs ... | Approval Workflow | Transfers (NEW) | Issue Chemicals | ...
```
- Positioned alongside other manager-level functions
- Integrated with existing requisition and approval workflows

### Components Used

1. **RegionalStockTransfer** (`regional-stock-transfer.tsx`)
   - Purpose: Manage regional stock transfers between regions
   - Features:
     - Create transfer requests with from/to region selection
     - View pending approvals from Regional Manager/Admin
     - Track transfer request status
     - Display available stock per region
   - Role-based Tabs:
     - "Create" tab for Regional Store Keepers
     - "Approve" tab for Regional Managers & Admins
     - "All Transfers" tab for HO Central Keepers

2. **StockTransfer** (`stock-transfer.tsx`)
   - Purpose: Manage district stock transfers between locations
   - Features:
     - Create transfer requests with from/to district selection
     - View pending approvals from District Officer/Admin
     - Track transfer request status
     - Display available stock per district
   - Role-based Tabs:
     - "Create" tab for District Store Keepers
     - "Approve" tab for District Officers & Admins
     - "All Transfers" tab for HO/District view

### Workflow Process

#### Regional Manager Transfer Flow
```
1. Regional Manager clicks "Transfers" tab
2. Selects source and destination regions
3. Chooses chemicals and quantities to transfer
4. Provides transfer reason
5. Submits request → Goes to Admin for approval
6. Tracks status in "My Transfers" or "Pending Approvals"
7. Once approved, transfer is recorded in system
```

#### District Officer Transfer Flow
```
1. District Officer clicks "Transfers" tab
2. Selects source and destination districts
3. Chooses chemicals and quantities to transfer  
4. Provides transfer reason
5. Submits request → Goes to Admin for approval
6. Tracks status in "My Transfers" or "Pending Approvals"
7. Once approved, transfer is recorded in system
```

### Permissions & Access Control

- **Can Create Transfers**: Regional Managers, District Officers, Regional/District Store Keepers
- **Can Approve Transfers**: Admin, Regional Managers (for regions), District Officers (for districts)
- **Can View All Transfers**: HO Central Keepers, HO Executives (read-only)
- **Cannot Access**: Staff, Inspection Team, Security Officers (unless viewing shared reports)

### Implementation Details

#### Tab Rendering Logic (chemical-dashboard.tsx)

```typescript
// For District Officer
{isDistrictOfficer() && (
  <TabsTrigger value="transfers">
    <ArrowRightLeft className="h-3 w-3 mr-1" />
    Transfers
  </TabsTrigger>
)}

// For Regional Manager and District Store Keeper
{!isAdmin() && (isRegionalManager() || (user?.user_roles?.name === "District Store Keeper")) && (
  <TabsTrigger value="regional-transfers">
    <ArrowRightLeft className="h-3 w-3 mr-1" />
    Transfers
  </TabsTrigger>
)}
```

#### Tab Content Rendering

```typescript
// District Officer transfer content
{isDistrictOfficer() && (
  <TabsContent value="transfers">
    <StockTransfer />
  </TabsContent>
)}

// Regional Manager transfer content
{isRegionalManager() && (
  <TabsContent value="regional-transfers">
    <RegionalStockTransfer />
  </TabsContent>
)}

// District Store Keeper transfer content
{(user?.user_roles?.name === "District Store Keeper") && (
  <TabsContent value="regional-transfers">
    <StockTransfer />
  </TabsContent>
)}
```

### Key Features

1. **Role-Based Tabs**
   - Different views based on user role (Create, Approve, View All)
   - Automatic tab selection based on user role on page load

2. **Stock Availability Check**
   - Shows available stock in source region/district
   - Prevents transfers exceeding available quantities

3. **Transfer Tracking**
   - View request status (Pending, Approved, Rejected)
   - See approval history with timestamps
   - Track who approved/rejected and reasons

4. **Approval Workflow**
   - Multi-level approvals for compliance
   - Rejection with reasons capability
   - Audit trail of all transfer requests

5. **Data Validation**
   - Prevent empty/invalid transfers
   - Validate quantities against available stock
   - Require transfer reason/notes

## Testing Checklist

- [ ] Regional Manager can access Transfer tab
- [ ] District Officer can access Transfer tab  
- [ ] Transfer tab shows correct role-based component
- [ ] Regional Manager can create regional transfer requests
- [ ] District Officer can create district transfer requests
- [ ] Transfers require valid source/destination selection
- [ ] Quantities cannot exceed available stock
- [ ] Approval workflow functions correctly
- [ ] Rejected transfers show rejection reason
- [ ] Audit logs record all transfer requests
- [ ] Soft delete works for cancelled transfers
- [ ] Stock is updated after approved transfer

## Deployment Notes

- Feature is enabled by default
- No additional permissions need to be granted
- Uses existing transfer infrastructure
- Compatible with current approval workflow system
- Integrates with existing audit logging

## Future Enhancements

- Bulk transfer requests for multiple chemicals
- Transfer scheduling for future execution
- Automatic reorder triggers
- Advanced analytics on transfer patterns
- Integration with requisition system for auto-filling

---

**Status**: Complete and Ready for Testing
**Date**: 2026-04-01
