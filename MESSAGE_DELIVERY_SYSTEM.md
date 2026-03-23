# Message Delivery System - Implementation Guide

## Overview
The message delivery system ensures that broadcast messages are automatically delivered and received by users when they log into the CHEMSTORE application. Messages are categorized by priority and users receive notifications for urgent communications.

## System Architecture

### Components

#### 1. Message Delivery Hook (`lib/hooks/use-message-delivery.ts`)
- **Purpose**: Automatically fetches and displays messages when a user authenticates
- **Triggers**: 
  - When user object is available (on login)
  - Every 30 seconds (polling for new messages)
- **Features**:
  - Unread message count notifications
  - Urgent message alerts (red toast notifications)
  - Automatic notification display

#### 2. API Endpoints

##### GET `/api/broadcasts/get`
- **Params**: `userId` or `userEmail`
- **Returns**: 
  - `received_broadcasts`: Messages sent to the user
  - `sent_broadcasts`: Messages sent by the user
  - `current_user`: User details
- **Features**:
  - Separate received/sent message tracking
  - Read/unread status for each message
  - Recipient count and read statistics for sent messages
  - Sender information for received messages

##### POST `/api/broadcasts/send`
- **Purpose**: Send broadcast messages to users
- **Params**: 
  - `title`: Message title
  - `content`: Message content
  - `priority`: urgent/high/medium/low
  - `broadcast_type`: role/location/hierarchy
  - `sender_id` or `sender_email`: Who is sending
- **Returns**:
  - `broadcast_id`: Unique message ID
  - `recipient_count`: Number of users who received it

##### POST `/api/broadcasts/mark-read`
- **Purpose**: Mark a message as read
- **Params**:
  - `messageId`: The broadcast message ID
  - `recipientId` or `userId` or `userEmail`: Who is marking it read

#### 3. Database Tables

##### broadcast_messages
- Core message storage
- Columns: id, sender_id, sender_role, title, content, priority, status, created_at
- RLS: Users can view received broadcasts, senders can update drafts

##### broadcast_recipients
- Tracks delivery and read status
- Columns: id, broadcast_message_id, recipient_id, is_read, read_at, created_at
- Links messages to recipients
- Tracks when each user reads a message

## Message Flow

### On User Login
```
1. User authenticates → Page mounts
2. useAuth hook provides user object
3. useMessageDelivery hook activates
4. API call to GET /api/broadcasts/get?userId={userId}
5. Messages fetched and categorized:
   - Unread messages → Toast notification
   - Urgent messages → Red alert toast (10s duration)
6. Messages displayed in EnhancedMessageCenter component
7. Polling starts (30s interval for new messages)
```

### When User Receives a Message
```
1. Admin/Authorized role sends broadcast via UI
2. POST /api/broadcasts/send creates broadcast_messages record
3. Recipients calculated based on broadcast_type:
   - role: All active staff
   - location: Staff in selected locations
   - hierarchy: Staff in selected regions
4. broadcast_recipients entries created for each recipient
5. Next time recipient logs in or polling runs:
   - GET /api/broadcasts/get fetches new messages
   - Unread count displayed
   - Urgent messages trigger alerts
```

### When User Reads a Message
```
1. User clicks on message in EnhancedMessageCenter
2. UI calls POST /api/broadcasts/mark-read
3. broadcast_recipients record updated:
   - is_read: true
   - read_at: current timestamp
4. Read statistics update for senders
```

## Usage Examples

### Sending a Broadcast
```typescript
const response = await fetch("/api/broadcasts/send", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    title: "URGENT: Chemical Allocation Required",
    content: "Please pick your allocation from the dropdown",
    priority: "urgent",
    broadcast_type: "role", // Send to all active staff
    sender_id: currentUser.id,
    sender_email: currentUser.email
  })
})
```

### Fetching Messages on Login
```typescript
const response = await fetch(`/api/broadcasts/get?userId=${user.id}`)
const { received_broadcasts, sent_broadcasts } = await response.json()

// Display unread count
const unreadCount = received_broadcasts.filter(m => !m.is_read).length
toast.info(`You have ${unreadCount} unread messages`)
```

### Marking Message as Read
```typescript
const response = await fetch("/api/broadcasts/mark-read", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    messageId: message.id,
    userId: user.id
  })
})
```

## Features

### 1. Automatic Notification
- Users receive toast notifications on login
- Unread message count displayed
- Urgent messages trigger red alerts

### 2. Message Categories
- **Received**: Messages from admin/authorized senders to the user
- **Sent**: Messages the user has sent (admin/authorized users only)

### 3. Read Tracking
- Each message has read/unread status per recipient
- Senders can see:
  - Number of users who read their message
  - Percentage of recipients who read it
  - Exact timestamp when each user read it

### 4. Priority Levels
- **Urgent** (Red): Immediate attention required
- **High** (Orange): Important
- **Medium** (Blue): Standard
- **Low** (Green): Informational

### 5. Broadcasting Scope
- **Role-based**: Send to all active staff (default)
- **Location-based**: Send to staff in specific locations
- **Hierarchy-based**: Send to staff in specific regions

## Security

### Role-Based Access
Only these roles can send broadcasts:
- Admin
- Regional Store Keeper
- District Store Keeper
- Head Office Central Stores Keeper

### Data Access
- Service role client used for API operations (bypasses RLS)
- Users can only see their own messages
- Senders can only see messages they sent and recipient status

### Audit Trail
- All message sends logged with sender, recipients, timestamp
- All read events recorded with user ID and timestamp
- Complete audit history maintained

## Monitoring & Debugging

### Console Logs (Development)
```javascript
// Check logs with [v0] prefix:
console.log("[v0] Loading broadcasts for user:", userId)
console.log("[v0] Found 5 unread messages")
console.log("[v0] Marking message as read:", messageId)
```

### API Response Structure
```json
{
  "success": true,
  "current_user": {
    "id": 123,
    "full_name": "John Doe",
    "email": "john@qcc.com"
  },
  "received_broadcasts": [
    {
      "id": "uuid",
      "title": "Message Title",
      "content": "Message content",
      "priority": "urgent",
      "sender_id": 456,
      "sender_name": "Admin Name",
      "is_read": false,
      "created_at": "2024-01-01T10:00:00Z"
    }
  ],
  "sent_broadcasts": [
    {
      "id": "uuid",
      "title": "Sent Message",
      "read_count": 15,
      "total_recipients": 20,
      "read_percentage": 75
    }
  ]
}
```

## Troubleshooting

### Messages Not Appearing
1. Check if user has `active` status in `qcc_users` table
2. Verify broadcast_recipients table has entries for the user
3. Check API response in browser DevTools Network tab
4. Check console logs for `[v0]` debugging messages

### Messages Not Updating
1. Check if polling is active (30s interval)
2. Verify localStorage is not blocking storage
3. Check if user ID is being passed correctly to API

### Urgent Alerts Not Showing
1. Verify message priority is set to "urgent"
2. Check if `is_read` is false (already read messages won't alert)
3. Ensure Sonner toaster is rendered in layout

## Configuration

### Polling Interval
Currently set to 30 seconds in `use-message-delivery.ts`
To change, edit line in hook:
```typescript
const interval = setInterval(fetchAndDisplayMessages, 30000) // 30 seconds
```

### Toast Duration
Urgent messages show for 10 seconds (configurable in hook):
```typescript
duration: 10000 // milliseconds
```

## Future Enhancements
- Real-time WebSocket delivery instead of polling
- Email notifications for urgent messages
- Message scheduling/delayed delivery
- Message templates with variables
- Read receipts with timestamps per recipient
- Message expiration and archival
