# Tally Card System - User Flow Guide

## Overview
The **Tally Card System** is a real-time inventory tracking mechanism that automatically creates entries when chemical issuances and receipts occur. It provides a complete audit trail of chemical movements across locations.

---

## Complete Tally Card Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    TALLY CARD LIFECYCLE                         │
└─────────────────────────────────────────────────────────────────┘

1. CREATION TRIGGER
   ↓
   [Issuance or Receipt Event Occurs]
   ├─ Chemical Receipt (from supplier) → Creates tally card
   ├─ Chemical Issuance (to location) → Creates tally card
   └─ Automatic generation by system

2. TALLY CARD INITIALIZATION
   ↓
   [New Card Created with]
   ├─ Card Number (Auto-generated unique ID)
   ├─ Chemical ID (Which chemical is tracked)
   ├─ Location ID (Which location has it)
   ├─ Opening Balance (Initial quantity)
   ├─ Opening Unit (Liters, KG, Boxes, etc.)
   ├─ Creation Date (Timestamp)
   └─ Created By (Staff member ID)

3. ONGOING TRACKING
   ↓
   [Tally Entries Record Movement]
   ├─ RECEIPT Entry
   │  ├─ Entry Type: 'receipt'
   │  ├─ Receipt Qty: Quantity received
   │  ├─ Reference: Voucher/Waybill number
   │  └─ Balance: Updated running total
   │
   ├─ ISSUE Entry
   │  ├─ Entry Type: 'issue'
   │  ├─ Issue Qty: Quantity issued out
   │  ├─ Reference: Issue voucher number
   │  └─ Balance: Updated running total
   │
   └─ ADJUSTMENT Entry (Manual reconciliation)
      ├─ Entry Type: 'adjustment'
      ├─ Difference: +/- quantity
      ├─ Reference: Reconciliation report #
      └─ Balance: Corrected total

4. CONTINUOUS MONITORING
   ↓
   [Real-time Balance Calculation]
   ├─ Opening Balance: 100 units
   ├─ + Receipts: 50 units
   ├─ - Issues: 30 units
   ├─ + Adjustments: 5 units
   └─ = Current Balance: 125 units

5. RECONCILIATION & AUDIT
   ↓
   [At scheduled intervals or manual request]
   ├─ Physical stock count
   ├─ Compare with tally balance
   ├─ Identify discrepancies
   ├─ Record adjustment entries
   └─ Close card when empty (is_active = false)
```

---

## Data Flow by Event Type

### Event 1: Chemical Receipt
```
Supplier → Store Receipt Voucher
                    ↓
         [System Triggers]
                    ↓
         Create/Update Tally Card
         + Add RECEIPT Entry
                    ↓
         tally_cards table
         tally_entries table
                    ↓
         Balance Updates Automatically
```

**Example:**
- Receipt of 100 liters of GLYPHOSATE
- Opening balance: 0
- Receipt quantity: 100
- New balance: 100 liters

---

### Event 2: Chemical Issuance
```
Issuance Request → Issue Voucher
                        ↓
              [System Triggers]
                        ↓
           Update Tally Card
           + Add ISSUE Entry
                        ↓
           Deduct from Balance
           tally_entries table
                        ↓
           New Balance = Old - Issued
```

**Example:**
- Current balance: 100 liters
- Issue quantity: 30 liters (to field)
- New balance: 70 liters
- Entry type: 'issue'
- Reference: Issue voucher #SIV-2024-001

---

### Event 3: Physical Reconciliation
```
Physical Stock Count
        ↓
Compare with Tally Balance
        ↓
   Discrepancy Found?
   ├─ YES → Create ADJUSTMENT entry
   │        Add/Remove variance
   │        Update balance
   │        Record reason
   │
   └─ NO → All balanced, no action needed
```

---

## Key Data Tables

### tally_cards
Represents individual tracking card for each chemical at each location.

| Column | Purpose |
|--------|---------|
| id | Unique identifier |
| card_number | Human-readable card ID (e.g., TC-2024-001) |
| chemical_id | Which chemical is tracked |
| location_id | Which location holds it |
| opening_balance | Starting quantity |
| opening_unit | Unit type (Liters, KG, Boxes) |
| created_date | When card was created |
| created_by | Staff member who created it |
| is_active | Is this card still in use? |
| notes | Additional remarks |

### tally_entries
Individual transaction records on a tally card.

| Column | Purpose |
|--------|---------|
| id | Entry identifier |
| card_id | Which tally card this entry belongs to |
| entry_date | When entry was recorded |
| entry_type | 'receipt', 'issue', or 'adjustment' |
| receipt_qty | Quantity received (if receipt) |
| issue_qty | Quantity issued (if issue) |
| balance | Running balance after this entry |
| reference_number | Voucher/Report number |
| recorded_by | Staff member who recorded it |
| notes | Transaction details |

---

## User Workflow: Step-by-Step

### For Storekeeper (Creating Tally Card)
```
1. Go to "Tally Cards" tab in Dashboard
2. Click "+ New Tally Card"
3. Fill in:
   - Chemical: [Select from dropdown]
   - Location: [Select storage location]
   - Opening Balance: [Quantity]
   - Opening Unit: [Liters/KG/Boxes]
   - Notes: [Any special info]
4. Click "Create Tally Card"
5. System generates Card Number automatically
6. Card created and ready to track movements
```

### For Field Officer (Recording Issue)
```
1. Issue chemical from store
2. Generate Issue Voucher (SIV)
3. System automatically creates ISSUE entry:
   - Deducts quantity from balance
   - Records voucher reference
   - Logs entry_type as 'issue'
4. Officer receives notification
5. Tally card balance updated in real-time
```

### For Auditor (Physical Reconciliation)
```
1. Request physical stock count
2. Staff count chemicals in storage
3. Compare actual count with Tally Card balance
4. If difference:
   - Create ADJUSTMENT entry
   - Record the variance
   - Provide explanation
5. Update tally card balance
6. Generate reconciliation report
7. Close card if stock depleted (is_active = false)
```

---

## Balance Calculation Formula

```
Current Balance = Opening Balance + Σ(Receipts) - Σ(Issues) + Σ(Adjustments)

Example Calculation:
Opening Balance:           100 units
+ Receipt (Vendor A):       50 units
+ Receipt (Store Transfer): 25 units
- Issue (Field Use):       -30 units
- Issue (Lab Experiment):  -20 units
+ Adjustment (Overcount):   +5 units
- Adjustment (Damage):      -3 units
─────────────────────────────────────
= Current Balance:          127 units
```

---

## Status & State Management

### Card States
- **Active** (is_active = true): Card actively tracking movements
- **Inactive** (is_active = false): Card closed (stock depleted or archived)

### Entry Types
- **Receipt**: Incoming chemical (receipt from supplier or transfer from HO)
- **Issue**: Outgoing chemical (issuance to field/staff)
- **Adjustment**: Reconciliation or correction (physical count variance)

---

## Critical Scenarios

### Scenario 1: Discrepancy Found
```
Tally Card Shows: 50 liters
Physical Count:   45 liters
Variance:        -5 liters (loss/damage)

Action:
1. Record ADJUSTMENT entry: -5 liters
2. New balance: 45 liters (matches reality)
3. Add reason: "Damaged containers discovered"
4. Auditor approves
```

### Scenario 2: Unplanned Receipt
```
Bonus shipment arrives unexpectedly

Action:
1. Create RECEIPT entry
2. Reference: New voucher number
3. Add quantity to balance
4. Tally card reflects new total
```

### Scenario 3: Partial Use
```
Chemical issued for multiple purposes
- Field application: 10 liters
- Lab testing: 2 liters
- Staff training: 1 liter

Action:
1. Individual ISSUE entries created
2. Each with separate reference number
3. Running balance updated after each
4. Total deduction: 13 liters
```

---

## Real-time Updates

Tally Card System Updates in Real-Time When:
- ✅ Receipt voucher is confirmed
- ✅ Issue voucher is generated
- ✅ Adjustment entry is recorded
- ✅ Physical reconciliation is completed
- ✅ Transfer between locations occurs

Users Receive Notifications When:
- 📢 Balance falls below minimum threshold
- 📢 Discrepancy detected during reconciliation
- 📢 Card reaches zero (depletion alert)
- 📢 Adjustment requires approval

---

## Summary

The **Tally Card System** provides:
1. **Automatic tracking** - No manual entry needed for receipts/issues
2. **Audit trail** - Complete history of all movements
3. **Real-time balance** - Always current quantity known
4. **Discrepancy detection** - Reconciliation identifies losses
5. **Accountability** - Records who created each entry
6. **Compliance** - Meets inventory control standards

This system ensures chemical inventory is always accurately tracked, enabling effective stock management and regulatory compliance.
