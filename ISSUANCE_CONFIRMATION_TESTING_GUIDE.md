# Issuance Confirmation System - Testing Guide

## Test Environment Setup

### Pre-requisites
1. Valid Supabase connection with all tables created
2. Test users created for each role
3. Test chemicals added to inventory
4. Locations configured with location hierarchy
5. Chemical stock initialized at locations

### Test Data Requirements
```
Locations:
- Location 1: Central Store (HO)
- Location 2: Regional Store (Region A)
- Location 3: District Store (District 1)
- Location 4: Field Office (District 1)

Test Chemicals:
- Chemical A: Stock 100 units at Location 1
- Chemical B: Stock 50 units at Location 2
- Chemical C: Stock 200 units at Location 3

Test Users:
- User 1: Head Office Central Keeper (Location 1)
- User 2: Regional Store Keeper (Location 2)
- User 3: District Store Keeper (Location 3)
- User 4: Head Office Staff (Location 1)
- User 5: Regional Staff (Location 2)
- User 6: District Staff (Location 3)
- User 7: Head Office Executive (HO)
- User 8: Head Office Account Head (HO)
- User 9: Admin
```

## Test Case Scenarios

### Test Case 1: Basic Confirmation Workflow

**Objective**: Verify basic issuance confirmation works correctly

**Setup**:
1. Login as: Head Office Central Keeper (User 1)
2. Navigate to: Issuance tab
3. Create issuance:
   - Chemical: Chemical A
   - Quantity: 10 units
   - To Location: Location 2
   - To User: Regional Store Keeper (User 2)
   - Purpose: "Stock Replenishment"

**Execute**:
1. Click "Issue" button
2. Confirm issuance creation

**Verify (as User 1)**:
1. Navigate to Confirmations tab
2. Click "Sent" tab
3. Verify issuance appears with status "Pending"

**Switch to User 2 (Regional Store Keeper)**:
1. Navigate to Confirmations tab
2. Click "Pending" tab
3. Verify issuance appears with:
   - Chemical Name: "Chemical A"
   - Quantity: 10 units
   - From Location: "Central Store"
   - To Location: "Location 2"
   - Issued By: "User 1"
   - Status: "Pending"
4. Click "Confirm" button
5. Review confirmation dialog
6. Click "Confirm Receipt" button
7. Verify success toast: "Issuance confirmed successfully!"
8. Navigate to "Confirmed" tab
9. Verify issuance now appears in confirmed list

**Verify Stock Update**:
1. Navigate to Inventory/Stock tab
2. Check Chemical A stock at Location 1: Should be 90 units
3. Check Chemical A stock at Location 2: Should be increased by 10
4. Verify transfer is logged in audit trail

**Expected Results**: ✓ PASS
- Issuance created successfully
- Confirmation dialog displays correct information
- Stock transferred between locations
- Issuance moved to confirmed tab
- Notification sent to issuer
- Audit trail updated

---

### Test Case 2: Permission-Based Access Control

**Objective**: Verify confirmation tab visibility rules are enforced

**Execute - Confirmations Tab Visibility**:

| User Role | Expected | Actual | Pass/Fail |
|-----------|----------|--------|-----------|
| Head Office Staff | YES | | |
| Regional Staff | YES | | |
| District Staff | YES | | |
| District Store Keeper | YES | | |
| Regional Store Keeper | YES | | |
| Head Office Central Keeper | YES | | |
| Head Office Executive | NO | | |
| Head Office Account Head | NO | | |
| Admin | YES | | |
| Audit Department | NO | | |
| Procurement Department | NO | | |
| Security Officer | NO | | |

**Test Steps for Each User**:
1. Login as user
2. Navigate to dashboard
3. Check if "Confirmations" tab is visible
4. Attempt direct navigation to confirmations (if tab hidden)
5. Verify access is granted/denied appropriately

**Expected Results**: ✓ PASS
- All YES roles can access confirmations
- All NO roles cannot access confirmations
- No errors or unexpected behaviors

---

### Test Case 3: Multi-Location Confirmation Chain

**Objective**: Verify confirmations work across multiple locations in sequence

**Setup**:
1. Create transfer chain: Location 1 → Location 2 → Location 3 → Location 4

**Step 1 - Location 1 to Location 2**:
1. Login as: Head Office Central Keeper (User 1)
2. Create issuance: 20 units Chemical B to Location 2
3. Login as: Regional Store Keeper (User 2)
4. Confirm issuance
5. Verify: Stock updated correctly

**Step 2 - Location 2 to Location 3**:
1. Login as: Regional Store Keeper (User 2)
2. Create issuance: 15 units Chemical B to Location 3
3. Login as: District Store Keeper (User 3)
4. Confirm issuance
5. Verify: Stock updated correctly

**Step 3 - Location 3 to Location 4**:
1. Login as: District Store Keeper (User 3)
2. Create issuance: 10 units Chemical B to Location 4
3. Login as: District Staff (User 6)
4. Confirm issuance
5. Verify: Stock updated correctly

**Verify Final Stock Levels**:
- Location 1: Reduced by 20 units
- Location 2: Increased 20, Reduced 15 = Net 5
- Location 3: Increased 15, Reduced 10 = Net 5
- Location 4: Increased 10 units

**Expected Results**: ✓ PASS
- All confirmations processed successfully
- Stock correctly transferred through chain
- Audit trail shows all transfers
- No data loss or duplication

---

### Test Case 4: Rejection Workflow

**Objective**: Verify rejection functionality and notification

**Setup**:
1. Create issuance: 5 units Chemical C from Location 3 to Location 4
2. Login as: District Staff (User 6)

**Execute Rejection**:
1. Navigate to Confirmations tab
2. Click "Pending" tab
3. Verify pending issuance is visible
4. Click "Reject" button
5. Rejection dialog appears with:
   - Chemical name: "Chemical C"
   - Quantity: 5 units
   - Textarea for rejection reason (empty, required)
6. Enter reason: "Chemical container was damaged during delivery"
7. Click "Reject Issuance" button
8. Verify success toast: "Issuance rejected"

**Verify Results**:
1. Check "Rejected" tab
2. Verify issuance appears with rejection reason visible
3. Login as: District Store Keeper (User 3)
4. Check notifications for rejection notice
5. Verify stock NOT transferred (remains at Location 3)

**Expected Results**: ✓ PASS
- Rejection recorded successfully
- Reason captured accurately
- Issuer notified of rejection
- Stock remains at source location
- Rejected issuance tracked in rejected tab

---

### Test Case 5: Pending Confirmations Alert

**Objective**: Verify alert displays correct count of pending items

**Setup**:
1. Create 3 issuances to same user
2. Leave all unconfirmed
3. Login as receiving user

**Execute**:
1. Navigate to Confirmations tab
2. Check alert box
3. Verify alert displays: "You have 3 pending confirmations"
4. Confirm 1 issuance
5. Refresh page
6. Verify alert updates to: "You have 2 pending confirmations"
7. Confirm remaining 2 issuances
8. Verify alert disappears

**Expected Results**: ✓ PASS
- Alert displays correct count
- Alert updates dynamically
- Alert disappears when no pending items

---

### Test Case 6: Sent Issuances Tab

**Objective**: Verify issuer can track sent confirmations

**Setup**:
1. Login as: Regional Store Keeper (User 2)
2. Create 3 issuances to different users
3. Have receivers confirm 2, leave 1 pending

**Execute**:
1. Navigate to Confirmations tab
2. Click "Sent" tab
3. Verify all 3 issuances visible
4. Check confirmation status for each:
   - Issuance 1: Confirmed (confirmed by User 4)
   - Issuance 2: Confirmed (confirmed by User 5)
   - Issuance 3: Pending (not confirmed yet)
5. Wait for User 6 to confirm issuance 3
6. Click Refresh button
7. Verify issuance 3 status updates to "Confirmed"

**Expected Results**: ✓ PASS
- Sent issuances display correctly
- Confirmation status updates in real-time
- All issuance details are accurate
- Refresh button updates status

---

### Test Case 7: Confirmed Issuances History

**Objective**: Verify confirmed tab maintains history accurately

**Setup**:
1. Confirm 5 different issuances over time
2. Confirm mix of:
   - Different chemicals
   - Different quantities
   - Different locations
   - Different dates

**Execute**:
1. Navigate to Confirmations tab
2. Click "Confirmed" tab
3. Verify all 5 confirmed issuances display
4. Verify each shows:
   - Chemical name
   - Quantity and unit
   - Location information
   - Issue date
   - Confirmation status: "Confirmed"
   - Issuer information
5. Scroll through confirmed history
6. Verify ordering (most recent first)

**Expected Results**: ✓ PASS
- All confirmed issuances visible
- Details display correctly
- History maintains chronological order
- No data loss or corruption

---

### Test Case 8: Data Integrity After Confirmation

**Objective**: Verify all related records updated correctly

**Setup**:
1. Create issuance with:
   - Requisition number: "REQ-2026-001"
   - Chemical: "Chemical A"
   - Quantity: 25 units
   - From: Location 1, To: Location 2

**Execute Confirmation**:
1. Receiver confirms issuance
2. Verify updates in multiple tables:

**Chemical Issuances Table**:
- confirmed = true
- Check timestamp updated

**Chemical Stock Table**:
- Location 1: Stock decreased by 25
- Location 2: Stock increased by 25
- last_updated = current timestamp

**Chemical Requisitions Table**:
- status = 'inactive'
- updated_at = current timestamp

**Authorization Notifications Table**:
- New record created
- user_id = issuer
- type = 'issuance_confirmed'
- read = false

**Audit Logs Table**:
- Entry logged with:
  - action = 'issuance_confirmed'
  - record_id = issuance ID
  - user_id = confirmer
  - timestamp = current

**Expected Results**: ✓ PASS
- All tables updated correctly
- Timestamps accurate
- No orphaned records
- Audit trail complete
- Notification created for issuer

---

### Test Case 9: Error Handling - Insufficient Stock

**Objective**: Verify graceful handling when stock insufficient

**Setup**:
1. Location 2 has only 5 units of Chemical A
2. Create issuance: 10 units to Location 3

**Execute**:
1. Receiver confirms issuance
2. System attempts stock transfer
3. Transfer fails (insufficient stock)
4. Verify behavior:
   - Issuance still marked as confirmed
   - Warning logged in console
   - Error message appears: "Stock transfer failed"
   - Stock not transferred
   - Requisition status updated to 'inactive'

**Expected Results**: ✓ PASS
- Confirmation completes (non-blocking error)
- Stock transfer error handled gracefully
- User notified of partial failure
- Audit trail reflects confirmation + error
- System remains stable

---

### Test Case 10: Error Handling - Missing User Location

**Objective**: Verify handling when user has no location assigned

**Setup**:
1. Create test user without location_id
2. Try to confirm issuance as this user

**Execute**:
1. Attempt confirmation
2. System should:
   - Display error: "Missing required data for confirmation"
   - Toast: "Error: Missing required data"
   - Prevent confirmation
   - Log error details

**Expected Results**: ✓ PASS
- Error caught before database update
- User notified with clear message
- Confirmation not recorded
- No partial data in database

---

## Performance Testing

### Test Case P1: Confirmation Response Time

**Objective**: Verify confirmation completes within acceptable time

**Setup**:
1. Typical issuance: 100 units
2. Normal network conditions

**Execute**:
1. Click "Confirm Receipt"
2. Measure time to:
   - Dialog displayed: < 500ms
   - Confirmation processed: < 2 seconds
   - Success toast shown: < 2.5 seconds

**Expected Results**: ✓ PASS
- Confirmation dialog: < 500ms
- Processing: < 2 seconds
- Total user experience: < 2.5 seconds

---

### Test Case P2: Pending Tab Load Time

**Objective**: Verify pending tab loads performantly with many issuances

**Setup**:
1. Create 100 pending issuances
2. User has access to all
3. Measure load time

**Execute**:
1. Navigate to Confirmations tab
2. Click Pending tab
3. Measure time to:
   - Tab content loads: < 1 second
   - Cards rendered: < 2 seconds
   - Scrollable: < 2.5 seconds

**Expected Results**: ✓ PASS
- Tab loads quickly
- Pagination/virtualization working
- UI responsive with large datasets

---

## UI/UX Testing

### Test Case U1: Mobile Responsiveness

**Objective**: Verify UI functions on mobile devices

**Setup**:
1. Open on mobile device (iOS/Android)
2. Or use browser mobile emulation

**Execute**:
1. Navigate to Confirmations tab
2. Verify layout on mobile:
   - Tabs stack properly
   - Cards readable
   - Buttons accessible
   - Dialogs fit screen
   - No horizontal scrolling
3. Test on tablet (landscape and portrait)

**Expected Results**: ✓ PASS
- Mobile layout responsive
- All features accessible
- No layout overflow
- Buttons easily tappable

---

### Test Case U2: Accessibility

**Objective**: Verify accessibility compliance

**Setup**:
1. Use accessibility testing tools
2. Screen reader testing
3. Keyboard navigation

**Execute**:
1. Test with screen reader (NVDA/JAWS)
2. Verify all buttons/text announced
3. Test keyboard navigation:
   - Tab through all elements
   - Enter/Space activates buttons
   - Arrow keys navigate tabs
   - Escape closes dialogs

**Expected Results**: ✓ PASS
- Screen reader reads all content
- Keyboard navigation works
- Focus indicators visible
- Semantic HTML used

---

## Test Result Summary Template

```
Test Date: __________
Tester: __________
Environment: __________

Test Results:
├─ Test Case 1: Basic Confirmation - [ ] PASS [ ] FAIL
├─ Test Case 2: Permission Control - [ ] PASS [ ] FAIL
├─ Test Case 3: Multi-Location Chain - [ ] PASS [ ] FAIL
├─ Test Case 4: Rejection Workflow - [ ] PASS [ ] FAIL
├─ Test Case 5: Pending Alert - [ ] PASS [ ] FAIL
├─ Test Case 6: Sent Issuances - [ ] PASS [ ] FAIL
├─ Test Case 7: Confirmed History - [ ] PASS [ ] FAIL
├─ Test Case 8: Data Integrity - [ ] PASS [ ] FAIL
├─ Test Case 9: Error Handling (Stock) - [ ] PASS [ ] FAIL
├─ Test Case 10: Error Handling (User) - [ ] PASS [ ] FAIL
├─ Performance Test 1: Response Time - [ ] PASS [ ] FAIL
├─ Performance Test 2: Load Time - [ ] PASS [ ] FAIL
├─ UI/UX Test 1: Mobile - [ ] PASS [ ] FAIL
└─ UI/UX Test 2: Accessibility - [ ] PASS [ ] FAIL

Failed Tests:
1. Test Case __: Description
   - Steps to reproduce:
   - Expected: 
   - Actual:
   - Screenshots/Logs:

Overall Status: [ ] READY FOR PRODUCTION [ ] NEEDS FIXES
Notes:
```

## Regression Testing Checklist

Before deploying changes to production:

- [ ] All test cases pass
- [ ] No regression in existing features
- [ ] Performance acceptable
- [ ] Accessibility maintained
- [ ] Mobile UI responsive
- [ ] Error handling working
- [ ] Notifications sending
- [ ] Audit trail recording
- [ ] Stock transfers accurate
- [ ] Database queries optimized
- [ ] No security vulnerabilities
- [ ] Documentation updated
- [ ] User training completed

## Known Limitations & Future Improvements

### Current Limitations:
1. Rejection feature shows placeholder message "Coming soon"
2. No batch confirmation capability
3. No photo/document attachment on confirmation
4. No digital signature requirement
5. No partial quantity confirmation

### Planned Improvements:
1. Full rejection workflow implementation
2. Batch confirmation feature
3. Document/photo attachment
4. Digital signature integration
5. Partial quantity confirmation
6. Mobile app integration
7. QR code scanning
8. Scheduled reminders for pending confirmations
9. Analytics dashboard
10. Custom reporting

## Support & Bug Reporting

### How to Report Issues:
1. Note exact test case that failed
2. Capture screenshot of error
3. Note user role and location
4. Describe expected vs actual behavior
5. Provide console error logs
6. Submit with:
   - Test date and time
   - Browser/device info
   - Steps to reproduce
   - Test data used
