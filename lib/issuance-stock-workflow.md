# Issuance Stock Confirmation Workflow

## Current Issue
- Stock is deducted from issuing location immediately when voucher is saved
- Stock is NOT credited to receiving location until confirmation
- This creates an imbalance: issuing location loses stock before confirmation happens
- Receiving location could be unable to use stock if confirmation is delayed

## Requested Workflow
1. **On Issuance Creation**: 
   - Deduct from issuing location (STAY THE SAME)
   - Create pending_stock entry for receiving location (NEW)
   
2. **On Confirmation**:
   - Move pending_stock to active_stock for receiving location (NEW)
   - Update issuance_records status to 'confirmed'
   
3. **Stock Availability**:
   - Receiving location can only USE stock from active_stock
   - Pending stock is reserved but cannot be used yet
   - Requisitions must check BOTH active_stock and pending_stock for availability

## Database Changes Required
1. Add `pending_stock` column to `chemical_stock` table (tracks stock pending confirmation)
2. Update stock calculation queries to include pending_stock in "available" calculations
3. Modify requisition availability checks to exclude pending_stock

## API Changes Required
1. `/api/issuance/save` - Create pending_stock entry for receiving location
2. `/api/issuance/confirm` - Move pending to active on confirmation
3. Stock queries - Update to differentiate between active and pending

## Files to Modify
- `app/api/issuance/save/route.ts` - Add pending_stock creation
- `components/issuance-confirmation.tsx` - Add confirm endpoint
- Stock queries throughout the system
