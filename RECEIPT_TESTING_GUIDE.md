# Receipt Form Testing Guide

## Quick Simulation Steps

### Step 1: Open the Receipt Form
1. Navigate to the Store Receipt Voucher form in the Digital Forms section
2. Verify that Head Office location is pre-selected in the "Receiving Location" dropdown

### Step 2: Test Validation - Location Required
1. Clear the location selector (if possible)
2. Try to click "Save as Draft" button
3. **Expected Result**: Button should be disabled (grayed out) OR an error should appear saying "Please select a receiving location"

### Step 3: Test Validation - From Source Required
1. Ensure location is selected (should be Head Office by default)
2. Leave the "From:" field empty
3. Try to click "Save as Draft" button
4. **Expected Result**: Button should be disabled OR error message appears

### Step 4: Test Validation - Items Required
1. Fill in:
   - From: "West Africa Chemicals"
   - Location: "Head Office" (default)
2. Leave the items table empty
3. Try to click "Save as Draft" button
4. **Expected Result**: Error message says "Please add at least one item with description and quantity"

### Step 5: Test Valid Submission
1. Fill in all required fields:
   - From: "West Africa Chemicals"
   - Location: "Head Office"
   - Add one item:
     - Description: "DANICIDE (471 Liters)"
     - Quantity: 29
     - Rate: 1200
     - Amount should auto-calculate to 34,800
2. Click "Save as Draft" button
3. **Expected Result**: 
   - Success message appears
   - Form resets
   - New form number is generated
   - Location defaults back to Head Office

### Step 6: Test Submit Action
1. Repeat Step 5 but click "Submit" instead of "Save as Draft"
2. **Expected Result**: Same as Step 5 but with submitted status

### Step 7: Test Stock Update
1. After successful submission from Step 5:
2. Navigate to Stock Management
3. Verify that the received chemical appears in Head Office inventory
4. **Expected Result**: Stock for "DANICIDE" increased by 29 units

### Step 8: Test Error Recovery
1. Try to submit a form with a chemical that doesn't exist in the system
2. **Expected Result**: 
   - Receipt still saves
   - Warning message shows about missing chemical
   - But receipt is successfully recorded

### Step 9: Test Form Number Generation
1. Submit multiple receipts in quick succession
2. Verify form numbers are sequential and unique
3. **Expected Result**: Numbers follow pattern AV-YYYYMMDD-0001, AV-YYYYMMDD-0002, etc.

### Step 10: Test Location Persistence
1. Select a different location (if available, like Nsawam Stores)
2. Fill in other form fields
3. Try to save
4. **Expected Result**: Location is properly saved to the receipt record

## Expected Success Indicators

✅ Form validates all required fields
✅ Head Office is the default location
✅ Location selector properly captures selection
✅ Receipt saves successfully with valid data
✅ Stock is updated when receipt is saved
✅ Form resets after successful submission
✅ Error messages are specific and helpful
✅ Buttons are disabled when form is invalid
✅ Multiple receipts can be added sequentially

## Troubleshooting

If validation still shows "Select receiving location":
- Check browser console for errors
- Verify LocationSelector component is properly bound
- Ensure Head Office location exists in database

If stock doesn't update:
- Check that chemical names match in the database
- Verify chemical_stock table has proper entries
- Check location_id is correctly saved

If form number generation fails:
- Check database has store_receipt_vouchers table
- Verify form number format in console logs
