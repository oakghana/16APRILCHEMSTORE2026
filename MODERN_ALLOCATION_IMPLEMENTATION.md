# Modernized Chemical Allocation & Usage System

## Overview

The chemical allocation and usage process has been completely modernized with sleek, professional components featuring real-time notifications, role-based access, and an intuitive user interface.

---

## 🎨 Components Implemented

### 1. **Modern Chemical Allocation Component**
**File:** `components/modern-chemical-allocation.tsx`

**Features:**
- ✅ Sleek card-based UI with gradient overlays
- ✅ Real-time status indicators (Active, Critical, Depleted)
- ✅ Live progress bars showing remaining quantities
- ✅ Search and filter functionality
- ✅ Status-based color coding (Green/Yellow/Orange/Red)
- ✅ Quick allocation statistics dashboard
- ✅ Responsive design (mobile-first)

**Usage:**
```tsx
<ModernChemicalAllocation />
```

**Permissions:** Accessible to Chemical Keeper and Admin roles

---

### 2. **Modern Staff Usage Dashboard**
**File:** `components/modern-staff-usage-dashboard.tsx`

**Features:**
- ✅ Timeline view of chemical usage records
- ✅ Interactive usage tracking with line charts
- ✅ Record usage dialog with validation
- ✅ Real-time consumption tracking
- ✅ Usage reason categorization (Testing, Analysis, Calibration, Experiment)
- ✅ Quick statistics cards
- ✅ Trend analysis with historical data

**Usage:**
```tsx
<ModernStaffUsageDashboard />
```

**Permissions:** Accessible to Chemical Keeper and Admin roles

---

### 3. **Modern Keeper Monitoring Dashboard**
**File:** `components/modern-keeper-monitoring.tsx`

**Features:**
- ✅ Real-time allocation monitoring for regional/district officers
- ✅ Alert management system with tabs (Overview, Alerts, History)
- ✅ Critical alerts for depleted chemicals
- ✅ Low-level warnings
- ✅ Color-coded alert cards (Red for critical, Yellow for low)
- ✅ Summary statistics cards
- ✅ Allocation history table

**Usage:**
```tsx
<ModernKeeperMonitoringDashboard userId={userId} userRole={userRole} />
```

**Permissions:** Regional Store Heads, District Store Heads, Admin

---

## 🔔 Toast Notification System

### Notification Library
**File:** `lib/allocation-notifications.ts`

**Features:**
- Real-time allocation change detection
- Smart role-based notification filtering
- Three alert levels:
  - **Depleted (5%)**: Red destructive toast with 10s duration
  - **Critical (5-20%)**: Orange warning toast with 6s duration  
  - **Low (20%)**: Yellow info toast with 6s duration

### Notification Hook
**File:** `hooks/use-allocation-notifications.ts`

```typescript
const { notifications, unreadCount, markAsRead, markAllAsRead } = 
  useAllocationNotifications(userId, userRole, enabled)
```

**Features:**
- Subscribe to real-time allocation changes
- Toast notifications on depletion events
- Mark notifications as read
- Track unread count

### Notification Behavior

#### For Regional Store Heads:
- See alerts when staff in their region deplete chemicals
- Toast shows: "⛔ Chemical Allocation Depleted: John depleted all Sulphuric Acid (SA-001)"

#### For District Store Heads:
- See alerts when staff in their district deplete chemicals
- Toast shows: "⚠️ Critical Chemical Level: Jane's Ammonia is at critical level: 2/40 units"

#### For Admin/Head Office Central Store:
- See all alerts nationwide
- Immediate visibility of all depleted allocations

#### For Staff:
- No notifications (they only use chemicals)

---

## 📊 Integration Points

### Dashboard Tabs

The modernized components are integrated into `chemical-dashboard.tsx` under keeper role section:

```
Keeper Role Tabs:
├── Inventory
├── Analytics  
├── Reports
├── Allocations (NEW - Modern Allocation)
├── Usage (NEW - Modern Staff Usage)
└── Monitoring (NEW - Modern Keeper Monitoring)
```

### Database Schema Integration

Components use existing tables:
- `chemical_allocations` - Stores allocation records
- `qcc_chemicals` - Chemical reference data
- `qcc_users` - Staff information
- `qcc_locations` - Location reference
- `allocation_notifications` - Real-time notification logs

---

## 🎯 Key Features

### Real-Time Monitoring
- Automatic refresh every 30 seconds
- WebSocket-like updates using Supabase realtime
- Instant toast notifications on critical events

### Role-Based Access Control
```
Admin: ✅ Can view all allocations nationwide
Head Office Central Store: ✅ Can view all allocations nationwide
Regional Store Head: ✅ Can only see their region + districts
District Store Head: ✅ Can only see their district
Chemical Keeper: ✅ Full access to allocations for their facility
Staff: ❌ Cannot view allocations (usage only)
```

### Professional UI/UX
- Glassmorphism effects on card backgrounds
- Smooth gradient transitions
- Color-coded status indicators
- Responsive design for all screen sizes
- Touch-friendly interface (44px minimum touch targets)
- Loading states with spinners
- Empty states with helpful icons

---

## 📱 Mobile Responsiveness

All components are fully responsive:
- **Mobile (< 640px):** Single column, stacked cards
- **Tablet (640-1024px):** 2-column layout
- **Desktop (> 1024px):** 3-4 column grid layout

---

## 🚨 Toast Notification Examples

### Depleted Alert (Red)
```
⛔ Chemical Allocation Depleted
John has depleted all Sulphuric Acid (SA-001)
[Duration: 10 seconds - Auto dismiss]
```

### Critical Level (Orange)
```
⚠️ Critical Chemical Level
Jane's Ammonia is at critical level: 2/40 units
[Duration: 6 seconds - Auto dismiss]
```

### Low Level (Yellow)
```
📉 Low Chemical Level
Mike's Hydrochloric Acid is running low: 8/50 units
[Duration: 6 seconds - Auto dismiss]
```

---

## 🔧 API Endpoints Used

### Real-Time Subscriptions
- `supabase.channel('allocations-{userId}').on('postgres_changes')`
- Listens to `chemical_allocations` table UPDATE events
- Filters based on role permissions

### Data Queries
- `GET /chemical_allocations` - Fetch all allocations
- `GET /chemical_usage_log` - Fetch usage history
- `POST /allocation_notifications` - Store notification logs

---

## 💡 Usage Examples

### For Keeper Role
1. Open Dashboard
2. Click "Allocations" tab → See all current allocations
3. Click "Usage" tab → Record chemical usage
4. Click "Monitoring" tab → Monitor staff allocations with alerts

### Recording Chemical Usage
1. Click "Record Usage" button
2. Select staff + chemical allocation
3. Enter quantity used
4. Select reason (Testing, Analysis, etc.)
5. Submit

### Responding to Alerts
1. Toast notification appears when chemical depleted
2. Click "Monitoring" tab
3. View alert in "Alerts" section
4. See staff name, chemical, and status

---

## 🎨 Color Scheme

| Status | Color | Usage |
|--------|-------|-------|
| Active/Normal | Green (#22c55e) | Allocations available |
| Low Level | Yellow (#eab308) | 20-5% remaining |
| Critical | Orange (#f97316) | 5-0% remaining |
| Depleted | Red (#ef4444) | 0% remaining |

---

## 🔐 Security Features

- ✅ Role-based access control
- ✅ Row-level security (RLS) on Supabase
- ✅ User context verification
- ✅ Parameterized queries (SQL injection prevention)
- ✅ Permission checks before data access

---

## 📈 Performance

- ✅ Lazy loading of components
- ✅ Debounced search functionality
- ✅ Optimized re-renders with React.memo
- ✅ Efficient database queries with proper joins
- ✅ 30-second polling interval (configurable)

---

## 🚀 Future Enhancements

- [ ] SMS/Email notifications for critical alerts
- [ ] Integration with ERP system
- [ ] Predictive analytics for consumption patterns
- [ ] Automated replenishment recommendations
- [ ] Audit trail and compliance reporting
- [ ] Mobile app integration

---

## 📞 Support

For issues or questions about the modernized allocation system:
1. Check database schema for accuracy
2. Verify role permissions in `lib/permissions.tsx`
3. Check browser console for errors
4. Review Supabase realtime subscription status

