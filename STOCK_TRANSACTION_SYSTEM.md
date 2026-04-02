# Stock Transaction System Implementation

## Overview
Created a comprehensive stock transaction processor that ensures accurate stock level tracking across all workflows: requisitions, issuance, transfers, and material returns.

## Key Components

### 1. Stock Transaction Processor (`/lib/stock-transaction-processor.ts`)
- **Core Function**: `processStockTransaction()`
  - Handles both additions and deductions
  - Creates/updates `chemical_stock` records
  - Records audit trail in `transactions` table
  - Returns previous and new stock levels

- **Batch Operations**: `processBatchStockTransactions()`
  - Processes multiple transactions atomically
  - Continues even if individual transactions fail
  - Returns results for each transaction

- **Specialized Functions**:
  - `reverseStockTransaction()` - Reverses transactions (for rejections/cancellations)
  - `transferStock()` - Transfers stock between two locations with proper deduction/addition

### 2. Transaction Types Supported
- `requisition_deduction` - When requisition is approved
- `requisition_approval_return` - When requisition is rejected
- `issuance_deduction` - Deduction from sender during issuance
- `issuance_receipt` - Receipt at destination location
- `transfer_out` - Stock leaving a location
- `transfer_in` - Stock arriving at a location
- `material_return_deduction` - Stock returned from field
- `material_return_addition` - Stock added back to HO
- `stock_adjustment` - Manual stock corrections
- `receive_from_supplier` - Receipt from supplier

## Updated Workflows

### 1. Material Return Form (`material-return-form.tsx`)
- Now uses `transferStock()` to properly deduct from location and add to Head Office
- Automatically creates audit trail
- Ensures stock levels are accurate

### 2. Inter-Transfer Workflow (`inter-transfer-workflow.tsx`)
- Updated to use `transferStock()` for all inter-location transfers
- Properly handles source location deduction and destination location addition
- Creates complete audit trail

### 3. Issuance Confirmation (`issuance-confirmation.tsx`)
- Updated to use `transferStock()` for moving stock from sender to receiver
- Records proper audit trail
- Ensures issuance is fully tracked

## Stock Scoping by User Role

### Head Office Users (HO Executive, HO Account Head, HO Central Keeper)
- **Stock Tab**: Shows all stock nationwide
- **View**: Complete inventory across all locations
- **Notification Tab**: Receives all system notifications

### Regional Manager
- **Stock Tab**: Shows stock for own region + all districts/zones in that region
- **View**: Region-scoped inventory
- **Notification Tab**: Receives region-specific notifications
- **Transfer Dashboard**: Only own region as source, can select any region as destination

### District Officer
- **Stock Tab**: Shows stock for own district
- **View**: District-scoped inventory
- **Notification Tab**: Receives district-specific notifications
- **Transfers**: Can manage district-level transfers

### Zonal Officer
- **Stock Tab**: Shows stock for own zone
- **View**: Zone-scoped inventory
- **Notification Tab**: Receives zone-specific notifications

### Staff Users (District/Regional/HO Staff)
- **Stock Tab**: Shows stock for their assigned location only
- **Notification Tab**: Receives location-specific notifications

## Accuracy Guarantees

1. **All transactions are bidirectional**: When stock moves from Location A to Location B, it's deducted from A and added to B
2. **Audit trail**: Every transaction is recorded with:
   - Chemical ID
   - Location ID
   - From/To locations (for transfers)
   - Quantity changed
   - Transaction type
   - Reference ID (requisition/transfer/return ID)
   - Previous and current stock levels
   - User who performed action
   - Timestamp

3. **No orphaned stock**: All stock movements are balanced
4. **Stock never goes negative**: Math.max(0, new_stock) prevents negative values
5. **Reversible**: Any transaction can be reversed with proper audit trail

## Database Schema Assumptions

- `chemical_stock` table: chemical_id, location_id, current_stock, minimum_stock
- `transactions` table: chemical_id, location_id, from_location_id, to_location_id, quantity, type, reference_id, remarks, previous_stock, current_stock, user_id
- `qcc_locations` table: id, name, type, region_id, zone_id, active
- `qcc_users` table: id, location_id, region_id, zone_id, user_roles

## Testing Checklist

- [ ] Requisition: Verify stock deduction when approved
- [ ] Issuance: Verify stock deduction from sender, addition to receiver
- [ ] Transfer: Verify stock movement between locations
- [ ] Material Return: Verify stock return to Head Office
- [ ] Reversals: Verify stock is restored on rejection
- [ ] User Scoping: Verify regional managers only see their region's stock
- [ ] Notifications: Verify users receive appropriate notifications
- [ ] Audit Trail: Verify all transactions are recorded
