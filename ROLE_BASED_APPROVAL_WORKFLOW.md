# Role-Based Chemical Request Approval Workflow

## Overview

This document describes the complete multi-level approval workflow for chemical requests with 5 defined user roles and their respective permissions.

---

## User Roles & Permissions

### 1. Admin
- **Can Create**: ✓ Yes (chemical requests)
- **Can Approve**: ✓ Yes (all requests at all levels)
- **Can View**: ✓ All requests system-wide
- **Access**: Admin panel for user role management

### 2. Head Office Authority
- **Can Create**: ✗ No
- **Can Approve**: ✓ Yes (regional requests - pending_ho status)
- **Can View**: ✓ All requests
- **Access**: Approval dashboard

### 3. Regional Manager
- **Can Create**: ✗ No
- **Can Approve**: ✓ Yes (district requests - pending_rm status)
- **Can View**: ✓ All requests in region
- **Access**: Approval dashboard

### 4. Officer in Charge
- **Can Create**: ✓ Yes (chemical requests)
- **Can Approve**: ✗ No
- **Can View**: ✓ All requests
- **Access**: Request creation and management

### 5. Staff (District/Regional/Head Office)
- **Can Create**: ✓ Yes (chemical requests)
- **Can Approve**: ✗ No
- **Can View**: ✓ Own requests only
- **Access**: Request creation and tracking

---

## Request Workflow

### Approval Flow

```
1. Staff/Officer submits request
   ↓
   Status: pending_rm (Pending Regional Manager)
   ↓
2. Regional Manager reviews and approves/rejects
   ↓
   If Approved → Status: pending_ho (Pending Head Office)
   If Rejected → Status: rejected
   ↓
3. Head Office Authority reviews and approves/rejects
   ↓
   If Approved → Status: approved
   If Rejected → Status: rejected
```

### Status States

- **pending_rm**: Waiting for Regional Manager approval
- **pending_ho**: Waiting for Head Office approval (after RM approves)
- **approved**: Final approval granted
- **rejected**: Request denied at any level

---

## Notification System

### Notifications Sent

1. **Request Submitted**
   - To: Requester
   - Message: "Your request for [Chemical] has been submitted for approval"
   - Type: Info

2. **Request Approved**
   - To: Requester
   - Message: "Your request for [Chemical] has been approved by [Role]"
   - Type: Success
   - Triggered: After approval at any level

3. **Request Rejected**
   - To: Requester
   - Message: "Your request for [Chemical] has been rejected by [Role]. Reason: [Notes]"
   - Type: Error
   - Triggered: After rejection at any level

### Notification Display

- Real-time bell icon in header showing unread count
- Notifications panel with full message history
- Mark as read / Dismiss functionality
- Real-time updates via Supabase subscriptions

---

## Key Components

### 1. ChemicalRequestCreation
- Allows Staff/Officer to create new requests
- Form validation
- Auto-submit notification
- Success feedback

### 2. ChemicalRequestApproval
- Approval interface for authorized roles
- Pending requests filtered by status
- Decision form with notes
- Approval history display

### 3. NotificationsDisplay
- Bell icon with unread badge
- Notification dropdown panel
- Real-time updates
- Dismissal and read marking

### 4. AdminUserRoleManager
- Admin-only interface
- Assign roles to users
- View role hierarchy
- Role permission descriptions

---

## Database Schema

### chemical_requests Table
```sql
- id (UUID)
- requester_id (BIGINT) - User ID
- chemical_name (VARCHAR)
- quantity (FLOAT)
- unit (VARCHAR) - ml, l, g, kg
- reason (TEXT)
- requester_location_id (BIGINT)
- status (VARCHAR) - pending_rm, pending_ho, approved, rejected
- rm_notes (TEXT) - Regional Manager's notes
- ho_notes (TEXT) - Head Office's notes
- requested_at (TIMESTAMP)
- updated_at (TIMESTAMP)
```

### approval_logs Table
```sql
- id (UUID)
- request_id (UUID)
- approved_by (BIGINT) - User ID
- status (VARCHAR) - approved, rejected
- notes (TEXT)
- approver_role (VARCHAR)
- timestamp (TIMESTAMP)
```

### notifications Table
```sql
- id (UUID)
- user_id (BIGINT)
- title (VARCHAR)
- message (TEXT)
- type (VARCHAR) - success, error, info, warning
- request_id (UUID) - Optional link to request
- read (BOOLEAN)
- created_at (TIMESTAMP)
```

---

## Permission Methods

### usePermissions() Hook

```typescript
// Request-related permissions
canCreateRequests() - Can create new requests
canApproveRegionalRequests() - Head Office Authority only
canApproveDistrictRequests() - Regional Manager only
canViewAllRequests() - Admin, Officers, Managers, Authorities
canViewOwnRequests() - Staff can view only their requests
canAccessAdmin() - Admin only for role management
```

---

## Testing Scenarios

### Scenario 1: Basic Request Creation
1. Login as Officer in Charge
2. Click "New Chemical Request"
3. Fill form with chemical details
4. Submit request
5. Verify notification sent
6. Verify status is pending_rm

### Scenario 2: Regional Manager Approval
1. Login as Regional Manager
2. View pending requests (pending_rm status)
3. Select request to review
4. Add approval notes
5. Click "Approve"
6. Verify request moves to pending_ho
7. Verify notification sent to requester

### Scenario 3: Head Office Final Approval
1. Login as Head Office Authority
2. View pending requests (pending_ho status)
3. Select request to review
4. Add approval notes
5. Click "Approve"
6. Verify request status is approved
7. Verify notification sent to requester

### Scenario 4: Request Rejection
1. During any approval stage
2. Add rejection reason in notes
3. Click "Reject"
4. Verify status is rejected
5. Verify rejection notification sent with reason

### Scenario 5: Admin Role Management
1. Login as Admin
2. Access admin panel
3. Select user to update role
4. Change role in dropdown
5. Verify role updated successfully

---

## Security Features

### Row Level Security (RLS)
- Users can only create requests as themselves
- Approval managers can only approve based on role
- Notifications only visible to intended recipient

### Permission Checks
- Frontend: Buttons and forms hidden based on role
- Backend: RLS policies enforce access control
- Database: All queries filtered by user context

---

## Troubleshooting

### Request not showing in approval dashboard
- Check user role is Regional Manager or Head Office Authority
- Verify request status matches expected status
- Check RLS policies are enabled

### Notifications not arriving
- Verify notifications table exists
- Check Supabase subscriptions are active
- Verify user_id is correctly set in notification

### Can't see all requests
- Check user role - Staff can only see own requests
- Admin and Officers see all requests
- Managers see regional/district requests

---

## Future Enhancements

1. Batch approval workflow
2. Request templates
3. Approval history reports
4. Email notifications
5. Request expiration and follow-up
6. Advanced filtering and search
7. Request bulk operations
8. Analytics dashboard
