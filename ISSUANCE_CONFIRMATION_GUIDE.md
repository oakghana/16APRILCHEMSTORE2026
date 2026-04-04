# Issuance Confirmation & Stock Workflow - Implementation Guide

## Overview

**Problem**: Previously, stock was deducted immediately when an issuance was created, but the receiving location couldn't use it until confirmation. If confirmation was delayed, the system appeared broken.

**Solution**: Implement a two-stage stock commitment:
1. **Pending Stock**: When issuance is created, stock is marked as "pending" at receiving location
2. **Active Stock**: When confirmation is done, pending stock becomes active (usable)

## Workflow Diagram

```
Issuing Location              Receiving Location
    │                              │
    ├─ Stock: 100        ────────► Stock Pending: 100
    │                              │
    │ (Deduct 50)         ────────► (Create pending 50)
    │
    ├─ Stock: 50                   Pending: 50
    │                              │
    │                         Confirm Receipt
    │                              │
    │                         ├─ Move 50 from pending to active
    │                         ├─ Stock: 50
    │                         └─ Pending: 0
```

## Technical Implementation

### 1. Database Schema Changes

The `chemical_stock` table needs a new column:

```sql
-- Add to chemical_stock table if not exists
ALTER TABLE chemical_stock 
ADD COLUMN pending_stock INTEGER DEFAULT 0;
```

**Column definitions:**
- `current_stock`: Active stock available for use (original column)
- `pending_stock`: Stock pending confirmation from receiving location (NEW)

### 2. Issuance Creation Flow (`/api/issuance/save`)

**Before**: 
- Deduct from issuing location's current_stock
- Nothing done for receiving location

**After**:
- Deduct from issuing location's current_stock (SAME)
- Create/increment pending_stock at receiving location (NEW)

### 3. Issuance Confirmation Flow (`/api/issuance/confirm`)

**When confirming issuance:**
1. Get issuance details and all items
2. For each item, move quantity from pending_stock → current_stock at receiving location
3. Update issuance_records status to 'confirmed'
4. Send notification to issuer

### 4. Stock Availability Queries

**For requisitions and issuances**, only use `current_stock`:
```typescript
// Wrong - includes pending stock that can't be used yet
const available = stock.current_stock + stock.pending_stock

// Correct - only count active stock
const available = stock.current_stock
```

Use the utility function:
```typescript
import { getActiveStock, canFulfillRequisition } from '@/lib/stock-availability-calculation'

const active = getActiveStock(stock)  // Only active stock
const canFulfill = canFulfillRequisition(stock, requiredQty)
```

## Files Modified

1. **`/app/api/issuance/save/route.ts`** ✓
   - Added: Create pending_stock entries for receiving location when issuance is saved

2. **`/app/api/issuance/confirm/route.ts`** ✓ (NEW)
   - New endpoint to handle confirmation
   - Moves pending_stock → current_stock
   - Updates issuance status

3. **`/components/issuance-confirmation.tsx`** ✓
   - Updated: Call `/api/issuance/confirm` instead of direct stock transfer
   - Cleaner workflow with pending stock management

4. **`/lib/stock-availability-calculation.ts`** ✓ (NEW)
   - Utility functions for stock calculations
   - Use for all stock availability checks

## Integration Points

### Component: Stock Display
```typescript
import { formatStockInfo, getPendingStock } from '@/lib/stock-availability-calculation'

const pending = getPendingStock(stock)
const formatted = formatStockInfo(stock)

// Display: "100 total (80 active, 20 pending confirmation)"
```

### Component: Requisition Creation
```typescript
import { canFulfillRequisition } from '@/lib/stock-availability-calculation'

const canCreate = canFulfillRequisition(stock, requiredQty)
// Won't allow issuance if pending stock would be used
```

### API: Stock Checks
```typescript
// For any stock query, always filter by active stock
const { data: stock } = await supabase
  .from('chemical_stock')
  .select('*')
  .eq('chemical_id', id)

if (stock && stock.current_stock >= requiredQty) {
  // Safe to proceed
}
```

## Business Rules

1. **Stock Deduction Timeline**:
   - Issuing location loses stock immediately on issuance creation
   - Receiving location gains pending stock on issuance creation
   - Pending becomes active ONLY on confirmation

2. **Availability**:
   - Receiving location CANNOT use stock until confirmed
   - Requisitions should only check `current_stock`
   - Display both active and pending in UI

3. **No Confirmation = No Access**:
   - If confirmation is delayed/rejected, stock remains pending
   - Receiving location cannot issue pending stock
   - System clearly shows the pending state

## Testing Checklist

- [ ] Create issuance from Location A to Location B
- [ ] Verify Location A loses stock immediately
- [ ] Verify Location B has pending stock (cannot use)
- [ ] Confirm issuance from Location B
- [ ] Verify Location B stock becomes active
- [ ] Verify Location B can now use the stock
- [ ] Test requisition blocking when only pending stock exists
- [ ] Test requisition success when active stock exists

## Future Enhancements

1. Add rejection workflow: pending_stock returns to issuer if rejected
2. Add expiration: auto-reject pending if not confirmed within 30 days
3. Add audit trail: track all stock state changes
4. Add analytics: show average confirmation time per location
