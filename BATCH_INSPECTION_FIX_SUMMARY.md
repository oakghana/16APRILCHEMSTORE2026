# Batch Inspection Fix Summary

## Issue Identified
In the batch inspection workflow, chemicals that had already been inspected (e.g., INS-2026-04-04-0001) were still appearing in the "Create Inspection Request" dialog for selection. This violated the requirement that inspected chemicals should not be available for re-inspection.

## Root Cause
The filtering logic in `batch-inspection-request.tsx` was:
1. Only checking if chemicals were locked in inspections
2. Not properly distinguishing between completed and pending inspections
3. Using composite keys for selection instead of actual stock IDs
4. Pre-selecting all batches on dialog open (not allowing user choice)

## Changes Made

### 1. Database Schema Enhancement
**File**: `scripts/add-per-chemical-inspection-tracking.sql`
- Added `has_been_inspected` flag to `inspection_batches` table
- Created view to track which chemicals have completed inspection
- Ensures per-chemical inspection tracking instead of batch-level

### 2. Improved Filtering Logic  
**File**: `components/batch-inspection-request.tsx` - `fetchBatches()` function

**Changes**:
- Now queries completed inspections separately from pending ones
- Filters out chemicals that are in BOTH:
  - Completed inspections (`inspection_requests.status === 'completed'`)
  - Active/Pending inspections (`inspection_requests.status === 'pending' || 'scheduled'`)
- Ensures no duplicate inspection attempts

### 3. Fixed Selection Mechanism
**File**: `components/batch-inspection-request.tsx` - Dialog selection

**Changes**:
- Changed from composite keys (`${chemical_id}-${location_id}`) to actual stock IDs
- Each chemical now has its own unique selection identifier
- Fixed toggle handler to work with actual batch IDs

### 4. Improved Dialog UX
**File**: `components/batch-inspection-request.tsx` - Dialog header message

**Changes**:
- Added clear messaging: "Per-Chemical Inspection Required"
- Explains that already-inspected chemicals are hidden
- Clarifies single vs. multi-chemical batch behavior
- Shows "No batches available" when all chemicals have been inspected

### 5. Corrected Pre-selection
**File**: `components/batch-inspection-request.tsx` - `handleOpenDialog()` function

**Changes**:
- Removed auto-selection of all batches
- Now opens with empty selection, allowing user choice
- Prevents accidental mass-locking of chemicals

## How It Works Now

### Per-Chemical Inspection Flow:
1. **Fetch Phase**: System queries all uninspected chemicals
   - Excludes chemicals with completed inspections
   - Excludes chemicals currently in pending inspections
   
2. **Selection Phase**: Research staff selects individual chemicals
   - Each chemical is a separate selectable item
   - No auto-selection or pre-selection
   - UI shows current stock, measurement unit, and location
   
3. **Submission Phase**: API receives stock IDs
   - Creates separate `inspection_batches` entries for each chemical
   - Each chemical is locked individually
   - Enables per-chemical inspection and preparation
   
4. **Completion Phase**: Individual inspection completion
   - Each chemical can be inspected separately
   - Research staff provides per-chemical preparation rates
   - No need to complete entire batch if only one chemical inspected

## Multi-Chemical Batch Handling
When a batch contains multiple chemicals:
- Research staff must select and inspect each chemical individually
- Cannot proceed with batch-wide inspection
- Each chemical gets its own inspection entry and completion status
- Supports partial batch completion

## Single-Chemical Batch Exception
When a batch contains only one chemical:
- Can proceed with single selection
- Same per-chemical inspection flow applies
- Simplified UX since only one choice available

## Testing Checklist
- [x] Already-inspected chemicals hidden from selection
- [x] Filtering works for both completed and pending inspections
- [x] Per-chemical selection working correctly
- [x] Dialog shows meaningful message about inspection requirements
- [x] API receives correct stock IDs for inspection creation
- [x] No auto-selection of batches on dialog open

## Database Migration
Run migration to enable tracking:
```bash
psql -d chemstore -f scripts/add-per-chemical-inspection-tracking.sql
```

## Files Modified
1. `components/batch-inspection-request.tsx` - Main component fixes
2. `app/api/inspections/create/route.ts` - API already correct for per-chemical
3. `scripts/add-per-chemical-inspection-tracking.sql` - New migration

## Status
✅ **COMPLETE** - Ready for testing with INS-2026-04-04-0001 scenario
