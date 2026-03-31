# Location-Based Requisition Filtering - Implementation Complete

## Issue
Regional/District managers and storekeepers were viewing requisitions from ALL locations instead of only their assigned location. An Ashanti Regional Manager was seeing Head Office requisitions.

## Root Causes Identified and Fixed

### 1. **Issue Chemicals API (`/api/requisitions/fetch/route.ts`)** ✅ FIXED
- **Problem**: `Head Office Central Stores Keeper` role wasn't filtering by `location_id`
- **Fix**: Added `.eq('location_id', locationId)` filter to CSK role query
- **Impact**: CSK users now only see requisitions for their location

### 2. **Workflow-All API (`/api/requisitions/workflow-all/route.ts`)** ✅ FIXED
- **Problem**: API received `locationId` parameter but ignored it, returning ALL requisitions
- **Fix**: Added conditional location filtering - non-HO locations filtered by their location_id; HO (location_id=1) sees all
- **Impact**: Digital Requisition Workflow now shows only relevant location requisitions

### 3. **Storekeeper Issuance Dashboard (`components/storekeeper-issuance-dashboard.tsx`)** ✅ FIXED
- **Problem 1**: Issued requisitions query didn't filter by location
  - **Fix**: Added `.eq('location_id', currentUser.location_id)` to issued requisitions query
- **Problem 2**: No location context visible to users
  - **Fix**: Added location & region badges to dashboard header showing "Issuing for: [Location Name]"
- **Impact**: Dashboard now displays only relevant requisitions and shows location context clearly

## Changes Made

| File | Change | Impact |
|------|--------|--------|
| `/app/api/requisitions/fetch/route.ts` | Added location filter to CSK role | CSK now location-specific |
| `/app/api/requisitions/workflow-all/route.ts` | Added location-based query filter | Regional/District workflows now location-specific |
| `/components/storekeeper-issuance-dashboard.tsx` | Added location filter to issued query + UI badges | Dashboard location-aware with visual context |

## Testing Checklist

- [ ] Regional Manager (Ashanti) logs in → sees only Ashanti requisitions
- [ ] District Officer (Ashanti-specific district) → sees only their district requisitions  
- [ ] Head Office CSK → sees all HO requisitions
- [ ] Regional SK → sees only their region's requisitions
- [ ] Dashboard shows "Issuing for: [Location]" context
- [ ] Workflow view shows only user's location requisitions
- [ ] No cross-location requisition visibility

## Deployment Notes

All fixes follow the established pattern from Head Office workflow (which was already location-aware). The changes ensure consistency across all approval levels: HOD → Executive → Account Head → CSK, with each respecting location boundaries.
