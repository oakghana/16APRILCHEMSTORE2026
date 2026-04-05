# Chemical Requisition Workflow Fixes Summary

## Date: April 5, 2026

## IMPORTANT: Zonal Officer = Zonal Head (Same Role)

---

## Correct Workflows Per Specification

### 1. HEAD OFFICE WORKFLOW
```
Requester → HOD → HO Executive → HO Account Head → Central Store Keeper (issues)
```
**Statuses:** `pending` → `hod_approved` → `ho_approved` → `account_approved` → `issued`

### 2. REGIONAL WORKFLOW
```
Requester → Regional Manager → Regional Store Keeper (issues)
```
**Statuses:** `pending` → `regional_approved` → `issued`

**Note:** Regional Manager ONLY sees pending requests from regional locations. NO district escalation.

### 3. DISTRICT/ZONAL WORKFLOW
```
Requester → District Officer/Zonal Head (approves AND issues)
```
**Statuses:** `pending` → `issued`

**Key Points:**
- District Officer and Zonal Head/Officer are interchangeable roles
- Both can approve AND issue chemicals (no separate store keeper)
- Zonal Head sees pending requests from all districts in their zone
- District Officer sees pending requests from their own district

---

### 3. Files Modified

#### API Routes:
1. **`app/api/requisitions/fetch/route.ts`**
   - Updated workflow comments
   - Fixed HO Executive to only see `hod_approved` status
   - Fixed Account Head to only see `ho_approved` status
   - Fixed Central SK to only see `account_approved` status

2. **`app/api/requisitions/approve/route.ts`**
   - Updated workflow comments
   - Fixed District Officer to issue directly (status → `issued`)
   - Fixed Zonal Officer/Head to issue directly (status → `issued`)
   - Removed outdated multi-approval logic
   - Updated notification workflow

3. **`app/api/requisitions/workflow-all/route.ts`**
   - Updated `getCurrentStage()` function with correct workflow
   - Updated `getNextApproverRole()` function with correct workflow
   - Removed references to non-existent District Store Keeper

#### Inspection Routes (Route Conflict Fix):
1. **Deleted:** `app/api/inspections/[inspectionId]/confirmations/route.ts`
2. **Deleted:** `app/api/inspections/[inspectionId]/add-rates/route.ts`
3. **Deleted:** `app/api/inspections/[inspectionId]/detail/route.ts`
4. **Created:** `app/api/inspections/[id]/add-rates/route.ts`
5. **Created:** `app/api/inspections/[id]/detail/route.ts`

---

### 4. Database Migration Required

Run these scripts in order:

1. **Test current data:** `scripts/test-requisition-workflows.sql`
2. **Migrate old statuses:** `scripts/migrate-workflow-statuses.sql`

This will migrate any requisitions stuck in old workflow states:
- `district_approved` → `issued`
- `zonal_approved` → `issued`
- `multi_approval_pending` → appropriate status based on approvals

---

### 5. Who Sees What (Quick Reference)

| Role | Sees Status | Location Filter | Action |
|------|-------------|-----------------|--------|
| **District Officer** | `pending` | Own district | Approve AND Issue → `issued` |
| **Zonal Officer/Head** | `pending` | All districts in zone | Approve AND Issue → `issued` |
| **Regional Manager** | `pending` | Regional locations only | Approve → `regional_approved` |
| **Regional SK** | `regional_approved` | Own regional location | Issue → `issued` |
| **HOD** | `pending` | HO locations | Approve → `hod_approved` |
| **HO Executive** | `hod_approved` | All HO | Approve → `ho_approved` |
| **Account Head** | `ho_approved` | All HO | Approve → `account_approved` |
| **Central SK** | `account_approved` | All HO | Issue → `issued` |

---

### 6. Testing Checklist

**District/Zonal Workflow:**
- [ ] District Officer can see `pending` requisitions from their district
- [ ] Zonal Officer/Head can see `pending` requisitions from all districts in zone
- [ ] District Officer approval sets status directly to `issued`
- [ ] Zonal Officer/Head approval sets status directly to `issued`

**Regional Workflow:**
- [ ] Regional Manager can see `pending` requisitions from regional locations ONLY
- [ ] Regional Manager does NOT see district requisitions
- [ ] Regional Manager approval sets status to `regional_approved`
- [ ] Regional SK can see `regional_approved` requisitions
- [ ] Regional SK issuance sets status to `issued`

**Head Office Workflow:**
- [ ] HOD can see `pending` HO requisitions
- [ ] HOD approval sets status to `hod_approved`
- [ ] HO Executive can see `hod_approved` requisitions only
- [ ] HO Executive approval sets status to `ho_approved`
- [ ] Account Head can see `ho_approved` requisitions only
- [ ] Account Head approval sets status to `account_approved`
- [ ] Central SK can see `account_approved` requisitions only
- [ ] Central SK issuance sets status to `issued`
