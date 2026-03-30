# QCC CHEMSTORE - STOCK TRANSFER WORKFLOW DOCUMENTATION

## OVERVIEW
The stock transfer system in QCC CHEMSTORE manages the movement of chemicals between districts and regions. It follows a structured approval workflow with role-based access control.

---

## DISTRICT STOCK TRANSFER WORKFLOW

### 1. WHO CAN CREATE TRANSFERS?
- **Regional Store Keeper** - Can create transfers between districts in their region
- **District Store Keeper** - Can create transfers between other districts (in theory, but in practice limited to their district)
- **Admin** - Can create any transfer

### 2. WHO APPROVES THE TRANSFER?
**→ DISTRICT STORE KEEPER (at the SOURCE district)**

In your example:
- Chemical: Glyphosate 480 SL
- From: OFFINSO DISTRICT
- To: OBUASI DISTRICT
- **Approver: District Store Keeper assigned to OFFINSO DISTRICT**

The District Store Keeper at OFFINSO sees ONLY pending transfers that originate from their district and can approve or reject them. Other District Store Keepers cannot see or approve this transfer.

**WHO CAN VIEW (READ-ONLY)?**
- Head Office Executive - Can view all transfers across all districts (read-only, cannot approve)
- Head Office Central Stores Keeper - Can view all transfers across all districts (read-only, cannot approve)
- Head Office Account Head - Can view all transfers across all districts (read-only, cannot approve)
- Admin - Can view all transfers and approve/reject

---

## STEP-BY-STEP FLOW FOR YOUR GLYPHOSATE REQUEST

### STEP 1: Creation
**Who:** Regional Store Keeper or District Store Keeper (OFFINSO)
**Action:** 
- Opens "Stock Transfers" → "District Stocks" tab
- Clicks "New Transfer"
- Fills form:
  - From: OFFINSO DISTRICT
  - To: OBUASI DISTRICT
  - Chemical: Glyphosate 480 SL
  - Quantity: 1 Liter
  - Reason: "For an emergency work"
- **Status set to: "PENDING APPROVAL"**
- System stores in `stock_transfer_requests` table with:
  - `status: "pending"`
  - `requested_by: <user_id of creator>`
  - `from_district_id: OFFINSO`
  - `to_district_id: OBUASI`

### STEP 2: Waiting for Approval
**Who:** District Store Keeper (OFFINSO)
**What they see:** The request appears in their "Approve" tab under "District Stocks"
**Status:** PENDING APPROVAL (amber badge with clock icon)

### STEP 3: Approval Decision
**Option A: APPROVE**

**Who:** District Store Keeper (OFFINSO)
**Action:** 
1. Clicks on the transfer request
2. Reviews details
3. Clicks "Approve" button
4. Confirmation dialog appears

**System does the following (lines 407-493 of stock-transfer.tsx):**

1. **Update Transfer Request:**
   ```
   status: "approved"
   approved_by: <OFFINSO District Store Keeper user_id>
   approved_at: <current timestamp>
   ```

2. **STOCK DEDUCTION from source (OFFINSO):**
   ```
   Find: chemical_stock record where chemical_id=Glyphosate AND location_id=OFFINSO
   Current stock = 3 Liters
   Action: Deduct 1 Liter → New stock = 2 Liters
   ```

3. **STOCK ADDITION to destination (OBUASI):**
   ```
   Find: chemical_stock record where chemical_id=Glyphosate AND location_id=OBUASI
   Case A: If stock exists (40 Liters)
           Action: Add 1 Liter → New stock = 41 Liters
   
   Case B: If stock doesn't exist in OBUASI
           Action: Create new chemical_stock record with:
                   - chemical_id: Glyphosate
                   - location_id: OBUASI
                   - current_stock: 1 Liter
                   - minimum_stock: 0
                   - maximum_stock: 10000
   ```

4. **NOTIFICATION sent to creator:**
   - Insert into `notifications` table
   - Title: "Transfer Request Approved"
   - Message: "Your transfer request for 1 Liters of Glyphosate 480 SL has been approved and stock has been moved."
   - Notification Type: "transfer_approved"
   - Severity: "INFO"

5. **UI Updates:**
   - Success toast: "Transfer approved - Stock has been moved between districts"
   - Transfer disappears from "Approve" tab
   - Appears in "All Transfers" tab with status "Approved" (green badge)
   - District stock levels refresh immediately

**Option B: REJECT**

**Who:** District Store Keeper (OFFINSO)
**Action:**
1. Clicks on the transfer request
2. Clicks "Reject" button
3. Fills "Reason for Rejection" field (e.g., "Insufficient stock remaining for emergency")
4. Clicks "Confirm Reject"

**System does the following (lines 495-542):**

1. **Update Transfer Request:**
   ```
   status: "rejected"
   rejection_reason: <reason provided>
   approved_by: <OFFINSO District Store Keeper user_id>
   approved_at: <current timestamp>
   ```

2. **NO STOCK CHANGES** - Stock remains unchanged in both districts

3. **NOTIFICATION sent to creator:**
   - Insert into `notifications` table
   - Title: "Transfer Request Rejected"
   - Message: "Your transfer request for 1 Liters of Glyphosate 480 SL has been rejected. Reason: Insufficient stock remaining for emergency"
   - Notification Type: "transfer_rejected"
   - Severity: "WARNING"

4. **UI Updates:**
   - Success toast: "Transfer rejected - The Regional SK has been notified"
   - Transfer disappears from "Approve" tab
   - Appears in "All Transfers" tab with status "Rejected" (red badge)

---

## STOCK DEDUCTION LOGIC IN DETAIL

When a transfer is **APPROVED**, stock deduction follows these rules:

### Source District (OFFINSO)
```
FROM: chemical_stock WHERE chemical_id = <chemical> AND location_id = OFFINSO
Action: current_stock = MAX(0, current_stock - transfer_quantity)
        (Uses Math.max(0, ...) to prevent negative stock)
```

### Destination District (OBUASI)
```
TO: chemical_stock WHERE chemical_id = <chemical> AND location_id = OBUASI

If exists:
  current_stock = current_stock + transfer_quantity

If NOT exists:
  Insert new chemical_stock record with:
  - chemical_id: <chemical>
  - location_id: OBUASI
  - current_stock: transfer_quantity
  - minimum_stock: 0
  - maximum_stock: 10000
```

**Important:** Stock deduction only happens on APPROVAL, not on request creation. Until approved, no stock changes occur.

---

## REGIONAL STOCK TRANSFER WORKFLOW (NEW)

Similar to district transfers, but:
- **Transfer between REGIONS** (not districts)
- **Created by:** Regional Store Keeper
- **Approved by:** HO Central Stores Keeper
- **Viewable by:** HO Executive (read-only), HO Central Keeper

---

## KEY ROLE ASSIGNMENTS FOR YOUR SCENARIO

To make your scenario work:

1. **Create/Assign OFFINSO District Store Keeper:**
   - Email: offinso-keeper@qccchemstore.com
   - Role: "District Store Keeper"
   - Location: OFFINSO DISTRICT
   - This user will approve the Glyphosate transfer

2. **Ensure OFFINSO has sufficient stock:**
   - Glyphosate 480 SL: at least 1 Liter in OFFINSO

3. **Ensure OBUASI exists:**
   - Location created in `qcc_locations` table
   - Type: "District"

---

## STATUS FLOW SUMMARY

```
CREATE REQUEST
    ↓
STATUS: pending
    ↓
District SK at SOURCE district sees in "Approve" tab
    ↓
    ├─→ APPROVE
    │     ├─ Status: approved
    │     ├─ Stock deducted from source
    │     ├─ Stock added to destination
    │     └─ Notification sent ✓
    │
    └─→ REJECT
          ├─ Status: rejected
          ├─ Stock unchanged
          └─ Notification sent (with reason)
    ↓
Transfer appears in "All Transfers" tab with final status
```

---

## WHO SEES WHAT?

| Role | Can Create | Can Approve | Can View |
|------|-----------|-----------|----------|
| Regional Store Keeper | ✓ (own region) | ✗ | ✓ (own region transfers) |
| District Store Keeper | ✓ | ✓ (own district only) | ✓ |
| HO Central Keeper | ✗ | ✗ | ✓ (all, read-only) |
| HO Executive | ✗ | ✗ | ✓ (all, read-only) |
| Admin | ✓ | ✓ | ✓ (all) |

---

## NOTIFICATIONS

When a transfer is approved or rejected, the **creator** (Regional/District SK) receives a notification in the notifications system:

**Approved:**
- Type: `transfer_approved`
- Severity: `INFO`
- Title: "Transfer Request Approved"
- Message includes chemical name, quantity, unit

**Rejected:**
- Type: `transfer_rejected`
- Severity: `WARNING`
- Title: "Transfer Request Rejected"
- Message includes chemical name, quantity, unit, and rejection reason

---

## SUMMARY FOR YOUR GLYPHOSATE CASE

1. **Who approves?** → **District Store Keeper at OFFINSO**
2. **Where does it go next?** → **If approved:** Stock moves (OFFINSO -1L, OBUASI +1L) and transfer marked "Approved"
3. **What's the next action?** → **Creator receives notification** and can view completed transfer in "All Transfers" tab
4. **How is stock deducted?** → **On approval:** OFFINSO stock reduced by 1L, OBUASI stock increased by 1L
