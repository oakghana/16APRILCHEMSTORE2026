# Chemical Requisition Workflow Fixes Summary

## Date: April 5, 2026

## Issues Fixed

### 1. CRITICAL: Route Conflict Error
**Error:** `You cannot use different slug names for the same dynamic path ('id' !== 'inspectionId')`

**Cause:** Two route folders existed with different parameter names:
- `app/api/inspections/[id]/`
- `app/api/inspections/[inspectionId]/`

**Fix:** 
- Deleted duplicate `[inspectionId]/confirmations/route.ts`
- Moved `[inspectionId]/add-rates/route.ts` and `[inspectionId]/detail/route.ts` to `[id]/` folder
- All routes now consistently use `[id]` parameter

---

### 2. Workflow Corrections

The approval workflow was incorrectly implemented. Here are the correct workflows per specification:

#### 2.1 HEAD OFFICE WORKFLOW
```
Requester → HOD → HO Executive → HO Account Head → Central Store Keeper (issues)
```
**Statuses:** `pending` → `hod_approved` → `ho_approved` → `account_approved` → `issued`

#### 2.2 REGIONAL WORKFLOW
```
Requester → Regional Manager → Regional Store Keeper (issues)
```
**Statuses:** `pending` → `regional_approved` → `issued`

#### 2.3 DISTRICT/ZONAL WORKFLOW
```
Requester → District Officer/Zonal Head (approves AND issues)
```
**Statuses:** `pending` → `issued`

**Key Change:** District Officer now handles BOTH approval AND issuance. There is no separate District Store Keeper role.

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

| Role | Sees Status | Action |
|------|-------------|--------|
| **HOD** | `pending` (HO location) | Approve → `hod_approved` |
| **HO Executive** | `hod_approved` | Approve → `ho_approved` |
| **Account Head** | `ho_approved` | Approve → `account_approved` |
| **Central SK** | `account_approved` | Issue → `issued` |
| **Regional Manager** | `pending` (regional location) | Approve → `regional_approved` |
| **Regional SK** | `regional_approved` | Issue → `issued` |
| **District Officer** | `pending` (district location) | Approve AND Issue → `issued` |

---

### 6. Testing Checklist

- [ ] District Officer can see pending district requisitions
- [ ] District Officer approval immediately sets status to `issued`
- [ ] Regional Manager can see pending regional requisitions
- [ ] Regional Manager approval sets status to `regional_approved`
- [ ] Regional SK can see `regional_approved` requisitions
- [ ] Regional SK issuance sets status to `issued`
- [ ] HOD can see pending HO requisitions
- [ ] HOD approval sets status to `hod_approved`
- [ ] HO Executive can see `hod_approved` requisitions
- [ ] HO Executive approval sets status to `ho_approved`
- [ ] Account Head can see `ho_approved` requisitions
- [ ] Account Head approval sets status to `account_approved`
- [ ] Central SK can see `account_approved` requisitions
- [ ] Central SK issuance sets status to `issued`
