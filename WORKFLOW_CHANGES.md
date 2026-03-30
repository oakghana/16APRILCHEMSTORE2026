# Role-Based Approval Workflow Implementation

## Overview
Implemented a comprehensive role-based approval workflow for chemical requisitions with distinct approval paths for regional and head office users.

## Key Changes

### 1. Dashboard Tab Visibility (`components/chemical-dashboard.tsx`)

#### New Role-Check Functions Added:
- `isHeadOfficeAccountHead()` - Identifies HO Account Head users
- `isRegionalManager()` - Identifies Regional Manager users  
- `canSeeApprovalTab()` - Returns true for Regional Manager, HO Executive, HO Account Head
- `shouldRemoveInventoryFromKeepers()` - Removes Inventory tab for Regional/District Store Keepers

#### Tab Visibility Changes:

**Removed/Hidden Tabs:**
- ❌ **Inventory tab** - REMOVED for Regional & District Store Keepers (only HO Central Keeper sees it)
- ❌ **Requisitions tab** - HIDDEN for HO Executive and HO Account Head
- ❌ **Issue Chemicals tab** - HIDDEN for HO Executive and HO Account Head
- ❌ **Confirmations tab** - HIDDEN for HO Executive and HO Account Head
- ❌ **Digital Requisition Workflow tab** - HIDDEN for HO Account Head (only Regional Manager & HO Executive)

**New/Updated Tabs:**
- ✅ **Approval Tab** - NOW VISIBLE for:
  - Regional Manager (to approve regional requisitions)
  - HO Executive (to approve HO requisitions)
  - HO Account Head (to endorse HO Executive approvals)

**Kept/Updated Tabs:**
- ✅ **Issuance** - Still visible for Regional/District Staff, but marked read-only for HO roles
- ✅ **Confirmations** - Only for Regional/District users and Keepers (NOT for HO Executive/Account Head)

### 2. Approval Workflow Logic (`components/ho-executive-approvals.tsx`)

#### Enhanced Request Filtering:

**Regional Manager Flow:**
- Sees requisitions from their region that are "pending" (not yet approved by regional manager)
- Can approve/reject to send to Regional Store Keeper for issuance

**Head Office Executive Flow:**
- Sees requisitions that have regional manager approval (if applicable) or are HO-level requests
- Approves to send to HO Account Head (for joint approval)
- Can reject at this stage

**Head Office Account Head Flow:**
- ONLY sees requests approved by HO Executive
- Must endorse before issuance can proceed
- Joint approval ensures accountability

#### Updated handleAction Function:
- Dynamically determines which approval field to update based on user role
- Regional Manager: Updates `regional_manager_approval` field
- HO Executive: Updates `head_office_executive_approval` field
- HO Account Head: Updates `head_office_account_head_approval` field
- Marks status as "approved" only when BOTH HO Executive AND Account Head approve

### 3. Database Schema Expectations

The system expects the `request_and_approval_workflow` table to have:
```
- regional_manager_approval (NULL | 'approved' | 'rejected')
- regional_manager_notes TEXT
- regional_manager_approved_at TIMESTAMP
- regional_manager_id INTEGER (FK to qcc_users)

- head_office_executive_approval (NULL | 'approved' | 'rejected')
- head_office_executive_notes TEXT
- head_office_executive_approved_at TIMESTAMP
- head_office_executive_id INTEGER (FK to qcc_users)

- head_office_account_head_approval (NULL | 'approved' | 'rejected')
- head_office_account_head_notes TEXT
- head_office_account_head_approved_at TIMESTAMP
- head_office_account_head_id INTEGER (FK to qcc_users)
```

## Requisition Approval Flow

### Regional/District Requisition:
```
1. Staff submits Digital Requisition
   ↓
2. Regional Manager reviews and approves (Approval tab)
   ↓
3. Regional Store Keeper sees it in Storekeeper Dashboard
   ↓
4. Storekeeper issues and generates voucher
   ↓
5. Receiver confirms receipt
   ↓
6. Stock deducted, Voucher finalized
```

### Head Office Requisition:
```
1. Head Office Staff submits Digital Requisition
   ↓
2. HO Executive reviews and approves (Approval tab)
   ↓
3. HO Account Head reviews and endorses (Approval tab - MUST BOTH APPROVE)
   ↓
4. HO Central Store Keeper sees it in Storekeeper Dashboard
   ↓
5. Storekeeper issues and generates voucher
   ↓
6. Receiver confirms receipt
   ↓
7. Stock deducted, Voucher finalized
```

## User Experience

### Regional Manager Dashboard:
- Only sees: Approval, Digital Requisitions, Stock, Usage, Transfers tabs
- Can approve/reject regional requisitions from their region
- Cannot see HO-level functions

### HO Executive Dashboard:
- Only sees: Approval, Transfers, Reports & Allocations tabs (NO requisition/confirmation/issuance/issue chemicals)
- Can approve regional manager requisitions
- Can approve HO requisitions (sends to Account Head)
- Read-only access to Issuance

### HO Account Head Dashboard:
- Only sees: Approval tab (NO requisitions/confirmation/issuance/issue chemicals)
- Only sees HO Executive approved requisitions
- Must endorse to finalize head office requisition approvals

### Regional/District Store Keepers:
- NO Inventory tab (only HO Central Keeper sees Inventory)
- Can see: Stock, Issuance, Transfers, Reports
- Can issue approved requisitions

## Security Implications

✅ **Dual Approval Required**: HO requisitions require BOTH Executive AND Account Head approval
✅ **Role Segregation**: Each role only sees relevant requests in their queue
✅ **Regional Isolation**: Regional Managers only see their region's requests
✅ **Audit Trail**: All approval actions logged with timestamps and user IDs

## Next Steps

1. Create database migration to add HO Account Head approval fields if not present
2. Update requisition creation logic to route to appropriate approvers
3. Implement notification system to alert approvers of pending requests
4. Add approval statistics to executive dashboards
5. Create approval history/audit reports
