# CHEMSTORE - Role-Based CRUD Permissions Matrix

## Executive Summary
This document defines the CRUD (Create, Read, Update, Delete) operations available to each role in the CHEMSTORE system. Each role has specific scope limitations and permission levels.

---

## 1. HEAD OFFICE ROLES

### 1.1 Admin
**Description:** System Administrator with full access to all functions
**Scope:** Global
**Permissions:**
| Resource | Create | Read | Update | Delete | Notes |
|----------|--------|------|--------|--------|-------|
| Users | ❌ | ❌ | ❌ | ❌ | Currently disabled - needs role-based enable |
| Roles | ❌ | ❌ | ❌ | ❌ | Currently disabled - needs role-based enable |
| Chemicals | ❌ | ❌ | ❌ | ❌ | Currently disabled - needs role-based enable |
| Stock | ❌ | ❌ | ❌ | ❌ | Currently disabled - needs role-based enable |
| Reports | ❌ | ❌ | ❌ | ❌ | Currently disabled - needs role-based enable |

**ISSUE FOUND:** Admin role has ALL permissions set to FALSE - this is a critical error. Admin should have full access.
**SOLUTION:** Update admin_permissions to set all to TRUE.

---

### 1.2 Head Office Central Stores Keeper
**Description:** Manages central stores at head office, receives chemicals, issues to regional stores
**Scope:** Head Office only
**Permissions:**
| Resource | Create | Read | Update | Delete | Scope |
|----------|--------|------|--------|--------|-------|
| Chemical Receipts | ✅ | ✅ | ✅ | ❌ | HO only |
| Chemical Issuances | ✅ | ✅ | ✅ | ❌ | HO only |
| Stock Transfers | ✅ | ✅ | ✅ | ❌ | HO only |
| Batch Inspections | ✅ | ✅ | ✅ | ❌ | HO only |
| Chemical Allocations | ✅ | ✅ | ✅ | ✅ | HO only |
| Staff Requisitions | ✅ | ✅ | ✅ | ❌ | HO only |

**Key Responsibilities:**
- Receive chemical shipments from procurement
- Verify batch quality and compliance
- Issue chemicals to regional/district stores
- Track inventory and stock levels
- Generate issuance vouchers

---

### 1.3 Head Office Executive
**Description:** Strategic oversight, national reporting, executive dashboards
**Scope:** Global (Read-only view of all data)
**Permissions:**
| Resource | Create | Read | Update | Delete | Scope |
|----------|--------|------|--------|--------|-------|
| Requisitions | ❌ | ✅ | ❌ | ❌ | All regions |
| Issuances | ❌ | ✅ | ❌ | ❌ | All regions |
| Receipts | ❌ | ✅ | ❌ | ❌ | All regions |
| Approvals | ❌ | ✅ | ✅ | ❌ | HO requisitions |
| Audit Logs | ❌ | ✅ | ❌ | ❌ | All regions |
| Reports & Analytics | ❌ | ✅ | ❌ | ❌ | All regions |
| Broadcasts | ✅ | ✅ | ✅ | ✅ | All staff |

**Key Responsibilities:**
- Approve HO department requisitions
- Review national-level analytics and reports
- Monitor approval workflows
- Send urgent broadcasts to all locations
- Export data for executive reporting

---

### 1.4 Head Office Account Head
**Description:** Financial authorization in the approval workflow
**Scope:** Head Office requisitions only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Accounts/Financials | ❌ | ✅ | ✅ | ❌ |
| Requisitions (HO) | ❌ | ✅ | ✅ | ❌ |
| Approvals (Finance) | ❌ | ✅ | ✅ | ❌ |
| Reports (Financial) | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Final financial authorization of HO requisitions
- Verify budget allocations
- Approve financial aspects of requests

---

### 1.5 Head Office Head of Department
**Description:** Department head approves staff chemical requisitions
**Scope:** Own department only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (Dept) | ❌ | ✅ | ✅ | ❌ |
| Approvals (First-level) | ✅ | ✅ | ✅ | ❌ |
| Reports (Dept) | ❌ | ✅ | ❌ | ❌ |
| Inventory (Dept) | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Review staff chemical requisitions
- Approve or reject requests from department staff
- Forward approved requests to HO Executive

---

### 1.6 Head Office Staff
**Description:** General staff requesting chemicals for work
**Scope:** Assigned to them only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (Own) | ✅ | ✅ | ✅ | ❌ |
| Chemical Stock (HO) | ❌ | ✅ | ❌ | ❌ |
| Received Chemicals | ❌ | ✅ | ✅ | ❌ |
| Receipts (Own) | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Request chemicals from the store
- Confirm receipt of allocated chemicals
- Track their chemical allocations

---

## 2. REGIONAL ROLES

### 2.1 Regional Manager
**Description:** Regional operations management with multi-district oversight
**Scope:** Assigned region + all districts within
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (Regional) | ✅ | ✅ | ✅ | ❌ |
| Approvals (Regional) | ❌ | ✅ | ✅ | ❌ |
| Staff Allocations | ✅ | ✅ | ✅ | ❌ |
| Regional Reports | ❌ | ✅ | ✅ | ❌ |
| Audit Logs | ❌ | ✅ | ❌ | ❌ |
| Broadcasts (Regional) | ✅ | ✅ | ✅ | ✅ |
| Usage Monitoring | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Approve district-level requisitions
- Monitor regional inventory and stock levels
- Generate regional reports and analytics
- Send regional broadcasts
- Forward approved requisitions to HO Executive

---

### 2.2 Regional Store Keeper
**Description:** Manages stores at regional level
**Scope:** Assigned region only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Stock (Regional) | ✅ | ✅ | ✅ | ✅ |
| Receipts (Regional) | ✅ | ✅ | ✅ | ✅ |
| Issuances (Regional) | ✅ | ✅ | ✅ | ✅ |
| Chemicals (Regional) | ✅ | ✅ | ✅ | ✅ |
| Transfers (Regional) | ✅ | ✅ | ✅ | ❌ |
| Users (Regional) | ❌ | ✅ | ❌ | ❌ |
| Reports (Regional) | ❌ | ✅ | ❌ | ❌ |
| Suppliers | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Receive chemicals from HO
- Issue chemicals to district stores
- Manage regional inventory
- Track regional stock levels
- Coordinate inter-regional transfers

---

### 2.3 Regional Staff
**Description:** General staff at regional level
**Scope:** Assigned to them only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (Own) | ✅ | ✅ | ✅ | ❌ |
| Stock (Regional View) | ❌ | ✅ | ❌ | ❌ |
| Chemicals (Assigned) | ❌ | ✅ | ❌ | ❌ |
| Receipts (Own) | ❌ | ✅ | ❌ | ❌ |
| Issuances (Own) | ❌ | ✅ | ❌ | ❌ |

---

## 3. DISTRICT ROLES

### 3.1 District Officer
**Description:** Handles all district-level approvals, requisitions, issuance
**Scope:** Assigned district only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (District) | ✅ | ✅ | ✅ | ❌ |
| Approvals (District) | ❌ | ✅ | ✅ | ❌ |
| Issuances (District) | ✅ | ✅ | ✅ | ❌ |
| Staff Allocations | ✅ | ✅ | ✅ | ❌ |
| District Reports | ❌ | ✅ | ✅ | ❌ |
| District Dashboard | ❌ | ✅ | ❌ | ❌ |
| Audit Logs (District) | ❌ | ✅ | ❌ | ❌ |
| Analytics (District) | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Approve district staff requisitions
- Manage district chemical allocations
- Generate district-level reports
- Monitor district inventory
- Forward approved requests to Regional Manager

---

### 3.2 District Staff
**Description:** General staff at district level
**Scope:** Assigned to them only
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Requisitions (Own) | ✅ | ✅ | ✅ | ❌ |
| Stock (District View) | ❌ | ✅ | ❌ | ❌ |
| Chemicals (Assigned) | ❌ | ✅ | ❌ | ❌ |
| Issuances (Own) | ❌ | ✅ | ❌ | ❌ |

---

## 4. SPECIALIZED ROLES

### 4.1 Zonal Officer
**Description:** Manages a zone of districts, approves inter-district transfers
**Scope:** Assigned zone (multiple districts)
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Stock (Zonal) | ❌ | ✅ | ❌ | ❌ |
| Transfers (Inter-district) | ❌ | ✅ | ✅ | ❌ |
| Requisitions (Zonal) | ❌ | ✅ | ✅ | ❌ |
| Users (Zonal) | ❌ | ✅ | ❌ | ❌ |
| Reports (Zonal) | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Approve inter-district stock transfers
- Forward approved requisitions to Regional Manager
- Monitor zonal-level operations

---

### 4.2 Security Officer
**Description:** Security and compliance officer with read-only access
**Scope:** Global
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Users | ❌ | ✅ | ❌ | ❌ |
| Reports | ❌ | ✅ | ❌ | ❌ |
| Approvals | ❌ | ✅ | ❌ | ❌ |
| Issuances | ❌ | ✅ | ❌ | ❌ |
| Analytics | ❌ | ✅ | ❌ | ❌ |
| Chemicals | ❌ | ✅ | ❌ | ❌ |
| Locations | ❌ | ✅ | ❌ | ❌ |
| Audit Trail | ❌ | ✅ | ❌ | ❌ |

**Key Responsibilities:**
- Monitor all system activities
- Generate audit reports
- Ensure compliance with regulations
- Investigate irregularities

---

### 4.3 Audit Inspector
**Description:** Audit team inspector - confirms batch inspections
**Scope:** Head Office
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Chemical Stock | ❌ | ✅ | ❌ | ❌ |
| Chemicals | ❌ | ✅ | ❌ | ❌ |
| Inspections | ✅ | ✅ | ✅ | ❌ |
| Audit Trail | ❌ | ✅ | ❌ | ❌ |

---

### 4.4 Procurement Inspector
**Description:** Procurement team inspector - confirms batch inspections
**Scope:** Head Office
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Chemical Stock | ❌ | ✅ | ❌ | ❌ |
| Chemicals | ❌ | ✅ | ❌ | ❌ |
| Inspections | ✅ | ✅ | ✅ | ❌ |

---

### 4.5 Security Inspector
**Description:** Security team inspector - confirms batch inspections
**Scope:** Head Office
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Chemical Stock | ❌ | ✅ | ❌ | ❌ |
| Chemicals | ❌ | ✅ | ❌ | ❌ |
| Inspections | ✅ | ✅ | ✅ | ❌ |

---

### 4.6 User Department Inspector
**Description:** User department inspector - confirms batch inspections
**Scope:** Head Office
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Chemicals | ❌ | ✅ | ❌ | ❌ |
| Inspections | ✅ | ✅ | ✅ | ❌ |

---

### 4.7 Research Staff
**Description:** Research department staff providing preparation rates
**Scope:** Global
**Permissions:**
| Resource | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| Stock (View) | ❌ | ✅ | ❌ | ❌ |
| Chemicals (View) | ❌ | ✅ | ❌ | ❌ |
| Inspections (View) | ❌ | ✅ | ❌ | ❌ |
| Preparation Rates | ✅ | ✅ | ✅ | ❌ |
| Reports (View) | ❌ | ✅ | ❌ | ❌ |

---

## CRITICAL ISSUES FOUND & SOLUTIONS

### Issue 1: Admin Role Disabled
**Problem:** All permissions for Admin role are set to `false`
**Status:** CRITICAL
**Solution:** Update `user_roles` permissions for Admin (role_id=1) to enable all access

### Issue 2: Inconsistent Permission Structure
**Problem:** Some roles use nested CRUD objects, others use tab_* boolean flags
**Status:** HIGH
**Solution:** Standardize to nested CRUD format (create, read, update, delete)

### Issue 3: Missing Scope Validation
**Problem:** No database RLS (Row Level Security) policies to enforce scope restrictions
**Status:** HIGH
**Solution:** Implement RLS policies for each table based on role and location

---

## IMPLEMENTATION CHECKLIST

- [ ] Fix Admin role permissions (set all to true)
- [ ] Standardize permission schema across all roles
- [ ] Implement RLS policies for scope enforcement
- [ ] Add permission validation middleware to API routes
- [ ] Test CRUD operations for each role
- [ ] Document scope limitations per role
- [ ] Add audit logging for permission checks
- [ ] Create permission cache/layer for performance

