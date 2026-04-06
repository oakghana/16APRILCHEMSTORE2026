# Research Staff Preparation Rate Entry - Enhanced Module

## Overview
The redesigned preparation rate submission module now allows research staff to:
1. **View complete chemical details** - quantity, expiry date, supplier information
2. **Add per-chemical rates** - not batch-wide, but individual rates for each chemical
3. **Edit rates before issuance** - update rates at any time before the chemical is issued
4. **Full CRUD support** - Create, Read, Update, Delete operations

## Key Enhancements

### 1. Enhanced Chemical Selection Screen
- Displays all chemicals in the inspection batch
- Shows for each chemical:
  - **Chemical Name**: The actual chemical name
  - **Batch Number**: Unique identifier for this batch
  - **Quantity**: Expected quantity in this batch
  - **Expiry Date**: When the chemical expires
  - **Supplier**: Which supplier provided this chemical
- Color-coded status badges:
  - **Green badge with checkmark**: Rate already submitted (can edit/delete)
  - **Amber badge**: Rate pending submission

### 2. Rate Submission Form
Once a chemical is selected, research staff sees:
- **Chemical Details Panel**: Quick reference showing quantity, expiry, and supplier
- **Form Fields** for the selected chemical only:
  - Preparation Rate (required)
  - Rate Unit (ml/L, g/L, etc.)
  - Dilution Ratio (1:100, 1:50, etc.)
  - Concentration Percentage
  - Application Method
  - Research Notes

### 3. CRUD Operations

#### CREATE (Add New Rate)
```sql
INSERT INTO preparation_rates (
  inspection_id, 
  batch_id, 
  batch_number,
  chemical_id, 
  preparation_rate, 
  rate_unit,
  dilution_ratio,
  concentration_percentage,
  application_method,
  research_notes,
  provided_by_user_id,
  status,
  created_at,
  updated_at
) VALUES (...)
```
- Submit form without existing rate
- Saves new rate to database
- Updates local state immediately
- Shows success toast notification

#### READ (View Rates)
```sql
SELECT * FROM preparation_rates 
WHERE inspection_id = ? 
AND batch_id = ?
```
- Fetches all rates for the inspection
- Displays status badges showing which chemicals have rates
- Shows edit/delete options for submitted rates
- Refreshes data after each operation

#### UPDATE (Edit Existing Rate)
```sql
UPDATE preparation_rates 
SET preparation_rate = ?,
    rate_unit = ?,
    dilution_ratio = ?,
    concentration_percentage = ?,
    application_method = ?,
    research_notes = ?,
    updated_at = NOW()
WHERE id = ?
```
- Click "Change" to select different chemical
- Edit values in the form
- Click "Update Rate" to save changes
- Rate must not be issued (can edit before issuance starts)

#### DELETE (Remove Rate)
```sql
DELETE FROM preparation_rates 
WHERE id = ? 
AND inspection_id = ?
AND batch_id = ?
```
- Red "Delete Rate" button appears only when rate exists
- Confirms before deletion (cannot be undone)
- Removes from database
- Updates UI immediately

## Usage Simulation

### Scenario: Research Staff QC-REQ-00004

#### Step 1: Open Rate Submission Modal
- Navigate to "Batch Inspection → Research Staff" section
- Click "Submit Rate" button for inspection INS-2026-04-05-0004

**Modal displays:**
```
Dialog: "Submit Preparation Rate"
Description: "For inspection INS-2026-04-05-0004, Submit the research-approved 
preparation rate and dilution specifications."

Chemical Selection Panel:
┌─────────────────────────────────────────────────────┐
│ 1. ODIM AFO - Batch: BAT-001          ✓ Submitted   │
│    Quantity: 50 Liters | Expiry: 05/04/2026         │
│    Supplier: ABC Chemicals                          │
│                                                      │
│ 2. Sulfur Dust - Batch: BAT-002       ⏳ Pending    │
│    Quantity: 25 kg | Expiry: 30/06/2026             │
│    Supplier: Chemical Import Ltd                    │
│                                                      │
│ 3. Glyphosate - Batch: BAT-003        ⏳ Pending    │
│    Quantity: 100 Liters | Expiry: 15/05/2026        │
│    Supplier: Global Agri Chemicals                  │
└─────────────────────────────────────────────────────┘
```

#### Step 2: SELECT CHEMICAL (First Time)
- User clicks on "Sulfur Dust" (pending rate)
- Modal transitions to rate form

**Form displayed:**
```
Selected Chemical: Sulfur Dust
Batch: BAT-002

Details Panel:
┌─────────────────────────────────────────────────────┐
│ Quantity: 25 kg | Expiry: 30/06/2026 | Supplier: ...│
└─────────────────────────────────────────────────────┘

Form Fields:
┌─────────────────────────────────────────────────────┐
│ Preparation Rate *      │ Rate Unit                 │
│ [2.5__________]         │ [kg/L______________]      │
│                                                      │
│ Dilution Ratio          │ Concentration %           │
│ [1:100__________]       │ [0.5____________]         │
│                                                      │
│ Application Method                                  │
│ [Foliar spray__________________]                    │
│                                                      │
│ Research Notes (optional)                           │
│ [Field tested on maize crop. Excellent results.    │
│  No phytotoxicity observed. Optimal coverage......]│
└─────────────────────────────────────────────────────┘
```

#### Step 3: CREATE - Submit New Rate
- User fills in form with preparation details
- Clicks "Submit Rate" button
- System inserts into database:

```
INSERT INTO preparation_rates:
{
  inspection_id: 'INS-2026-04-05-0004',
  batch_id: 'BAT-002',
  batch_number: 'BAT-002',
  chemical_id: 2,
  preparation_rate: 2.5,
  rate_unit: 'kg/L',
  dilution_ratio: '1:100',
  concentration_percentage: 0.5,
  application_method: 'Foliar spray',
  research_notes: 'Field tested on maize crop...',
  provided_by_user_id: 45,
  status: 'submitted',
  created_at: 2026-04-05T10:15:00Z,
  updated_at: 2026-04-05T10:15:00Z
}
```

**Result:**
- Toast: "Rate submitted for Sulfur Dust ✓"
- Modal resets to chemical selection
- "Sulfur Dust" now shows green "✓ Submitted" badge
- User can submit rates for remaining chemicals

#### Step 4: SELECT ANOTHER CHEMICAL
- User clicks on "Glyphosate" (pending rate)
- Form clears and shows Glyphosate details
- User enters rate: 3.0 ml/L, dilution 1:50, etc.
- Clicks "Submit Rate"
- Successfully submitted, badge changes to green

#### Step 5: READ - View Submitted Rates
Back in chemical selection:
```
1. ODIM AFO       ✓ Submitted    (already had rate)
2. Sulfur Dust    ✓ Submitted    (just submitted)
3. Glyphosate     ✓ Submitted    (just submitted)
```

All rates now visible to research staff and other roles.

#### Step 6: UPDATE - Edit Existing Rate
- User clicks "Change" button to go back to selection
- Clicks on "Sulfur Dust" again
- Form shows EXISTING values:
  ```
  Preparation Rate: 2.5
  Rate Unit: kg/L
  Dilution Ratio: 1:100
  Concentration %: 0.5
  Application Method: Foliar spray
  ```
- User changes preparation rate from 2.5 to 2.8 (better coverage)
- Updates concentration to 0.6
- Clicks "Update Rate" button
- System updates database:

```
UPDATE preparation_rates 
SET preparation_rate = 2.8,
    concentration_percentage = 0.6,
    updated_at = NOW()
WHERE id = 123
AND inspection_id = 'INS-2026-04-05-0004'
AND batch_id = 'BAT-002'
```

**Result:**
- Toast: "Rate submitted for Sulfur Dust ✓"
- Form resets, user can continue editing other chemicals
- Updated rate is now active

#### Step 7: DELETE - Remove Rate (Mistake Correction)
- User realizes the Glyphosate rate was entered incorrectly
- Goes back to chemical selection
- Clicks on "Glyphosate"
- Red "Delete Rate" button appears
- Clicks "Delete Rate"
- Confirmation dialog: "Delete rate for Glyphosate? This cannot be undone."
- Confirms deletion
- System executes:

```
DELETE FROM preparation_rates 
WHERE id = 456
AND inspection_id = 'INS-2026-04-05-0004'
AND batch_id = 'BAT-003'
```

**Result:**
- Toast: "Rate deleted successfully ✓"
- Glyphosate badge changes back to amber "⏳ Pending"
- "Delete Rate" button disappears
- Form resets
- User can re-submit corrected rate if needed

## Data Model

### preparation_rates table
```sql
CREATE TABLE preparation_rates (
  id: integer (PK),
  inspection_id: uuid (FK → inspection_requests.id),
  batch_id: uuid (FK → inspection_batches.id),
  batch_number: text,
  chemical_id: integer (FK → chemicals.id),
  preparation_rate: numeric,
  rate_unit: text,
  dilution_ratio: text,
  concentration_percentage: numeric,
  application_method: text,
  research_notes: text,
  provided_by_user_id: integer (FK → qcc_users.id),
  status: text ('submitted', 'confirmed', 'archived'),
  created_at: timestamp,
  updated_at: timestamp
);
```

### inspection_batches table (enriched)
```sql
SELECT 
  b.*,
  c.name, c.measurement_unit,
  r.supplier_id, r.expiry_date, r.total_volume, 
  s.name as supplier_name
FROM inspection_batches b
LEFT JOIN chemicals c ON b.chemical_id = c.id
LEFT JOIN chemical_receipts r ON r.id = 
  (SELECT id FROM chemical_receipts 
   WHERE chemical_id = b.chemical_id 
   LIMIT 1)
LEFT JOIN suppliers s ON r.supplier_id = s.id
WHERE b.inspection_id = ?
```

## Before Issuance Check

When chemical is about to be issued:
1. System checks `preparation_rates` table for the batch
2. If rate exists and status = 'submitted':
   - ✅ Can proceed with issuance
   - Research approval confirmed
3. If rate is missing or status ≠ 'submitted':
   - ❌ Block issuance
   - Show error: "Research rate must be submitted before issuance"
4. Before issuance starts:
   - Research staff can still edit/delete rates (workflow dependent)
   - After issuance: rates become read-only (archived)

## Performance Notes
- Batch data enriched with receipt info on initial fetch
- Rates loaded with inspection batches
- Local state updates immediately for better UX
- Database consistency checked on next refresh
- Confirmation dialogs prevent accidental deletions

## Security
- Research staff can only see inspections for their location
- Can only edit/delete own submitted rates
- Rates immutable after issuance starts (audit trail)
- All operations logged in audit table
