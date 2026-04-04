# Regional Manager Approval Tab - Setup Guide

## Issue Identified

Regional Managers were not seeing chemical requisitions from district officers in their approval tab. The issue had two parts:

### 1. **Workflow Type Mismatch**
- District Officers create: `request_type: 'district_requisition'` 
- Regional Managers see: `request_type: 'regional_requisition'` ONLY
- **Why**: District and Regional requisitions follow DIFFERENT approval paths:
  - **District Requisition Flow**: District Officer → District Store Keeper (stays local)
  - **Regional Requisition Flow**: Staff → Regional Manager → Regional Store Keeper (goes through RM)

### 2. **Correct Behavior**
Regional Managers should NOT see district requisitions in their approval tab because:
- District requisitions don't need RM approval - they're handled locally at the district level
- Only REGIONAL staff requisitions require RM approval

## Solution Implemented

### For Chemical Issuance (Issue Dropdown)
The fix applied to `location-filtered-user-select.tsx` allows RSKs to see staff from ANY location in their region when selecting who to issue chemicals to.

### For Approval Workflow  
The fix ensures Regional Managers only see regional requisitions (where they're actually needed in the approval chain).

## How to Use

### As District Officer (e.g., Offinso DO):
1. Create a **District Requisition** - This stays local between DO and District SK
2. This will NOT appear in Regional Manager's approval tab (by design)
3. It will appear in District Officer's "My Requests" and District Store Keeper's approval queue

### As Regional Manager:
1. You see requisitions from staff in your REGION
2. BUT only those with `request_type: 'regional_requisition'`
3. Staff must select "Regional" location type when creating requisitions for you to see them

### To Request Chemicals Through Regional Manager:
Staff should create a **Regional Requisition** (not District) with:
- Location Type: "Regional" 
- This routes through: Staff → Regional Manager → Regional Store Keeper

## Database Tables

- `request_and_approval_workflow`: Stores all requisitions with different request_types
- `qcc_locations`: Links districts to regions via `region_id`
- `qcc_users`: Staff linked to locations and roles

## Approval Routes

| Requisition Type | Path | Involves RM? |
|---|---|---|
| **District Requisition** | DO → DSK | ❌ No |
| **Regional Requisition** | Staff → RM → RSK | ✅ Yes |
| **HO Staff Requisition** | HOD → Exec → AH → CSK | ❌ No |

## Testing the Fix

1. **District Officer creates requisition**: Should appear in their location's approval queue
2. **Regional Staff creates regional requisition**: Should appear in RM's approval queue
3. **RSK issues chemicals**: Can select from ANY staff in their region (issue dropdown fix)
