# CHEMSTORE Approval Workflows Documentation Index

## Complete Documentation Package for All Three Locations

**Created**: April 2026  
**Version**: 2.0 - Complete Review  
**Scope**: Central (HO), Regional, and District approval workflows

---

## 📚 Documentation Files Overview

### 1. **APPROVAL_WORKFLOWS_COMPLETE_REVIEW.md** (746 lines)
**Purpose**: Comprehensive reference document for all approval scenarios

**Contents**:
- Executive summary of all workflow types
- 7 different approval workflows:
  - Chemical requisitions (HO, Regional, District variants)
  - Receipt & inspection (all locations)
  - Material returns
  - Inter-location transfers
  - Stock allocations
  - Batch inspections
  - Digital forms
- Complete permission matrices by location
- Status transition flows
- Bottleneck detection system
- Cross-location scenarios
- Rejection & appeal workflows
- Audit & compliance procedures
- 20 detailed sections with tables and examples

**Best For**: 
- Management reviews
- System documentation
- Compliance audits
- Understanding complete workflows
- Training materials

**Read This First**: ✅ Start here for complete understanding

---

### 2. **APPROVAL_WORKFLOWS_VISUAL_SUMMARY.md** (663 lines)
**Purpose**: Visual diagrams and flowcharts for quick understanding

**Contents**:
- 11 detailed workflow diagrams using ASCII art
- Requisition workflows (all 4 location scenarios)
- Receipt inspection workflows
- Material return process
- Inter-location transfer paths
- Status transition flowchart
- Rejection & appeal visualizations
- Location hierarchy diagram
- Bottleneck detection flowchart
- Approval status legend
- Decision tree for routing

**Best For**:
- Quick reference during approvals
- Training & onboarding
- Visual learners
- Wall posters/printed guides
- Presentations

**Use When**: You need a quick visual reference, not detailed text

---

### 3. **APPROVAL_WORKFLOWS_TEST_SCENARIOS.md** (792 lines)
**Purpose**: Complete QA/UAT testing guide with 21 test cases

**Contents**:
- 21 comprehensive test cases
- Part 1: Head Office testing (7 test cases)
- Part 2: Regional location testing (3 test cases)
- Part 3: District location testing (3 test cases)
- Part 4: Cross-location testing (2 test cases)
- Part 5: Inspection workflow (1 test case)
- Part 6: Rejection & appeal (2 test cases)
- Part 7: Bottleneck monitoring (3 test cases)
- Part 8-13: Additional testing (Audit, Permissions, Notifications, Performance, Edge Cases, Data Integrity)
- Testing checklists
- Known issues & workarounds

**Best For**:
- QA teams
- UAT preparation
- Test case execution
- Validation of workflows
- Regression testing

**Use When**: Preparing to test the system or validating changes

---

### 4. **APPROVAL_WORKFLOWS_INDEX.md** (This File)
**Purpose**: Navigation guide for all approval workflow documentation

---

## 📋 Quick Navigation by Role

### For Users (Requesters)
1. **Need to submit a requisition?**
   - Read: Visual Summary → Section 1 (Requisition Workflows)
   - Your location determines your workflow
   - Check status via Dashboard

2. **Rejected? Need to resubmit?**
   - Read: Complete Review → Section 12 (Rejection & Appeal)
   - Visual Summary → Section 6 (Rejection Flowchart)

3. **Want to know approval status?**
   - Read: Complete Review → Section 10 (Bottleneck Detection)
   - Check Dashboard for notifications

### For Approvers (HOD, Managers, Officers)
1. **Learning your role in approval chain?**
   - Read: Visual Summary → All diagrams for your location
   - Complete Review → Sections 1-4 (relevant to your location)
   - Complete Review → Section 8 (Permission Matrix)

2. **Need to approve something?**
   - Visual Summary → Workflow diagram for your location
   - Check email or Dashboard notifications
   - Complete Review → Section 10 (Bottleneck Detection for guidance)

3. **Something stuck? Need to escalate?**
   - Complete Review → Section 10 (Bottleneck Detection)
   - Complete Review → Section 17 (Common Issues & Resolutions)

### For System Administrators
1. **Setting up workflows for first time?**
   - Read: Complete Review → All sections sequentially
   - Visual Summary → All diagrams
   - Test Scenarios → For validation

2. **Need to troubleshoot issues?**
   - Complete Review → Section 17 (Common Issues)
   - Complete Review → Section 20 (Summary Matrix)
   - Test Scenarios → Edge Cases section

3. **Running UAT or QA?**
   - Test Scenarios → All test cases
   - Complete Review → All verification points
   - Visual Summary → For expected results

### For Auditors & Compliance Officers
1. **Audit trail verification?**
   - Complete Review → Section 13 (Audit & Compliance)
   - Complete Review → Section 19 (Data Integrity)
   - Test Scenarios → Part 8 (Audit Trail Testing)

2. **Permission verification?**
   - Complete Review → Section 8 (Permission Matrix)
   - Test Scenarios → Part 9 (Permission Testing)

3. **Workflow compliance?**
   - Complete Review → All sections
   - Visual Summary → All diagrams
   - Test Scenarios → All test cases

---

## 🎯 Location-Specific Navigation

### HEAD OFFICE (CENTRAL) Workflows

**Requisition Workflow**:
- **Simple Path**: Visual Summary → Section 1.1 & 1.2
- **Detailed**: Complete Review → Sections 1.1 & 1.2
- **Testing**: Test Scenarios → Part 1 (HO-01 through HO-07)

**Special Cases**:
- Accounts Department fast-track: Complete Review → 1.2, Test Scenarios → HO-02
- Multiple rejections: Complete Review → 12, Test Scenarios → REJ-02
- Bottlenecks: Complete Review → 10, Test Scenarios → BOT-01 to BOT-03

**Inspection Process**:
- Visual Summary → Section 2.1
- Complete Review → Section 2.1 & 6
- Testing → Test Scenarios → INS-01

### REGIONAL Location Workflows

**Key Characteristics**:
- Simplified 3-step approval (no HOD)
- Faster processing (24-36 hours vs 72-96 for HO)
- Can escalate to HO if needed

**Requisition**:
- Visual Summary → Section 1.3
- Complete Review → Section 1.3
- Testing → Test Scenarios → REG-01

**Transfers**:
- Visual Summary → Section 4.2
- Complete Review → Section 4.2
- Testing → Test Scenarios → REG-02

### DISTRICT Location Workflows

**Key Characteristics**:
- Most streamlined (only 2 approval levels)
- Fastest processing (24-36 hours)
- Self-contained (no complex escalations)

**Requisition**:
- Visual Summary → Section 1.4
- Complete Review → Section 1.4
- Testing → Test Scenarios → DIST-01

**Escalation**:
- Complete Review → Section 11 (Cross-location scenarios)
- Test Scenarios → DIST-03 & XLoc-02

---

## 🔑 Key Workflow Differences at a Glance

| Aspect | HO (Non-Accounts) | HO (Accounts) | Regional | District |
|--------|-------------------|---------------|----------|----------|
| Steps | 5 | 4 | 3 | 3 |
| Includes HOD | Yes | NO (skip) | No | No |
| Timeline | 72-96 hrs | 48-72 hrs | 24-36 hrs | 24-36 hrs |
| Complexity | High | Medium | Low | Lowest |
| Inspection | Mandatory | Included | Manager only | Manager only |
| Reference | CR 1.1 & 1.2 | VS 1.2, T HO-02 | CR 1.3, T REG-01 | CR 1.4, T DIST-01 |

---

## 📖 Cross-Reference Quick Links

### By Topic

**Approval Chains**:
- Head Office: CR 1.1-1.2, VS 1.1-1.2
- Regional: CR 1.3, VS 1.3
- District: CR 1.4, VS 1.4

**Rejections**:
- Single rejection: CR 12, TS REJ-01
- Multiple rejections: CR 12, TS REJ-02
- Appeal process: CR 12, VS 6

**Escalations**:
- HOD bottleneck: CR 10, TS BOT-01
- Account Head delay: CR 10, TS BOT-02
- 72-hour critical: CR 10, TS BOT-03
- District escalation: CR 11, TS DIST-03

**Inspections**:
- HO Inspection: CR 2.1, VS 2.1, TS INS-01
- Regional: CR 2.2, VS 2.2
- District: CR 2.3, VS 2.3

**Transfers**:
- Central to Regional: CR 4.1, VS 4.1
- Regional to District: CR 4.2, VS 4.2
- HO Staff requests Regional: CR 11A, TS XLoc-01

**Permissions**:
- Permission matrix: CR 8, TS PERM-01
- Access control: TS PERM-02
- Role capabilities: CR 8

**Audit**:
- Audit trail: CR 13, TS AUD-01
- Stock consistency: TS DATA-02
- System performance: TS PERF-01

---

## 📊 Statistics & Metrics

### Document Statistics
| Document | Lines | Sections | Test Cases | Diagrams |
|----------|-------|----------|-----------|----------|
| Complete Review | 746 | 20 | N/A | 1 |
| Visual Summary | 663 | 11 | N/A | 11 |
| Test Scenarios | 792 | 13 | 21 | N/A |
| **Total** | **2,201** | **44** | **21** | **12** |

### Workflow Metrics
| Location | Approval Steps | Timeline | Complexity |
|----------|----------------|----------|-----------|
| HO Normal | 5 | 72-96 hrs | High |
| HO Accounts | 4 | 48-72 hrs | Medium |
| Regional | 3 | 24-36 hrs | Low |
| District | 3 | 24-36 hrs | Lowest |

---

## 🛠️ How to Use These Documents

### Scenario 1: New User Learning System
1. Start: Visual Summary → Quick reference
2. Then: Complete Review → Deep understanding
3. Apply: Test Scenarios → Practice

### Scenario 2: Need Quick Answer
1. Visual Summary → Section with your topic
2. If more detail needed → Complete Review cross-reference
3. If testing → Test Scenarios → Relevant test case

### Scenario 3: Troubleshooting Problem
1. Complete Review → Section 17 (Issues & Resolutions)
2. If not resolved → Test Scenarios → Edge Cases
3. If still stuck → Review full Complete Review relevant section

### Scenario 4: Auditing/Compliance Check
1. Complete Review → Section 13 (Audit & Compliance)
2. Visual Summary → All diagrams (for overview)
3. Test Scenarios → All test cases (for validation)

### Scenario 5: QA/Testing
1. Test Scenarios → Read entire document
2. Complete Review → Reference for expected behavior
3. Visual Summary → Verify against diagrams

---

## 📝 Document Abbreviations

- **CR**: Complete Review
- **VS**: Visual Summary
- **TS**: Test Scenarios
- **HO**: Head Office (Central)
- **Req**: Requisition
- **SK**: Store Keeper

Examples:
- "CR 1.1" = Complete Review, Section 1.1 (HO Requisition)
- "TS REG-01" = Test Scenarios, Regional Test Case 01
- "VS 4.1" = Visual Summary, Diagram 4.1 (HO to Regional Transfer)

---

## 🔬 Research Department Preparation Rate Workflow (NEW)

### Overview
The Research Department provides preparation rates during batch inspections in consultation with the HO Central Store Keeper.

### Workflow Steps

```
┌─────────────────────────────────────────────────────────────────────┐
│         RESEARCH DEPARTMENT PREPARATION RATE WORKFLOW               │
└─────────────────────────────────────────────────────────────────────┘

  1. Batch Inspection Scheduled
          │
          ▼
  2. HO Central Store Keeper requests preparation rate
          │
          ▼
  3. Research Staff reviews chemical batch information
          │
          ▼
  4. Research Staff consults with HO Central Store Keeper
          │
          ▼
  5. Research Staff submits preparation rate:
     • Preparation rate (g/L, ml/L, kg/ha, etc.)
     • Concentration percentage
     • Dilution ratio
     • Recommended volume per hectare
     • Application method
     • Research notes
          │
          ▼
  6. HO Central Store Keeper receives notification
          │
          ▼
  7. HO Central Store Keeper reviews & confirms rate
          │
     ┌────┴────┐
     ▼         ▼
  CONFIRMED   REJECTED
     │         │
     ▼         ▼
  Rate attached   Research Staff
  to inspection   resubmits
```

### Roles & Permissions

| Role | Create Rate | Confirm Rate | View Reports | Executive Dashboard |
|------|-------------|--------------|--------------|---------------------|
| Research Staff | ✅ | ❌ | ✅ (Own) | ❌ |
| HO Central Store Keeper | ❌ | ✅ | ✅ | ✅ |
| HO Executive | ❌ | ❌ | ✅ | ✅ |
| Admin | ✅ | ✅ | ✅ | ✅ |

### Database Tables

- **preparation_rates**: Stores all submitted preparation rates
- **preparation_rates_executive_report**: View for executive reporting

### Key Components

- `ResearchStaffDashboard`: Dashboard for Research Staff to submit rates
- `PreparationRateExecutiveReport`: Executive reporting on all preparation rate activities
- `ConfirmPreparationRates`: Interface for HO Central Store Keeper to confirm rates

### Access Points

- Research Staff: Batch Inspection tab (auto-redirects to Research Staff Dashboard)
- HO Central Store Keeper: Batch Inspection tab → "Confirm Prep Rates" tab
- Executives: Batch Inspection tab → "Executive Reports" tab

---

## 🔄 Workflow Types Covered

1. ✅ Chemical Requisitions (HO, Regional, District)
2. ✅ Receipt & Inspection (all locations)
3. ✅ Material Returns
4. ✅ Inter-location Transfers
5. ✅ Stock Allocations (Research Lab)
6. ✅ Batch Inspections (all locations)
7. ✅ Digital Forms
8. ✅ Bottleneck Detection & Escalation
9. ✅ Rejection & Appeal Processes
10. ✅ Cross-location Scenarios

---

## 🎓 Training Guide

### For New Staff (Requesters)
**Reading Order**:
1. Visual Summary → Section 1.1-1.4 (5 mins)
2. Complete Review → Section 1 (20 mins)
3. Complete Review → Section 9 (10 mins - Status Transitions)
4. Practice: Create draft requisition

**Duration**: ~1 hour to understand, 2-3 hours to master

### For New Approvers
**Reading Order**:
1. Visual Summary → All relevant diagrams for your role (10 mins)
2. Complete Review → Sections 1, 8, 10 (30 mins)
3. Complete Review → Section 9 (Status) + 17 (Issues) (20 mins)
4. Test Scenarios → Relevant test cases for your role (30 mins)

**Duration**: ~2 hours to understand, full day for hands-on

### For System Administrators
**Reading Order**:
1. Complete Review → All sections (full read) (2 hours)
2. Visual Summary → Review all diagrams (30 mins)
3. Test Scenarios → All test cases (2-3 hours)
4. Complete Review → Cross-reference as needed

**Duration**: Full day for complete understanding

### For Auditors
**Reading Order**:
1. Complete Review → Section 13 (30 mins)
2. Complete Review → Section 8 (Permission Matrix) (20 mins)
3. Visual Summary → All diagrams for overview (15 mins)
4. Test Scenarios → Audit-related tests (1 hour)

**Duration**: ~2 hours

---

## 🔗 Important Hyperlinks in Code

### Location Utility
- **File**: `/vercel/share/v0-project/utils/location-approval-workflow.ts`
- **Functions**: 
  - `getApprovalWorkflow(locationType, department, role)`
  - `getWorkflowSummary()`
  - `isStoreKeeperRole()`

### Permission System
- **File**: `/vercel/share/v0-project/lib/permissions.tsx`
- **Key Methods**:
  - `canApproveRegionalRequests()`
  - `canApproveDistrictRequests()`
  - `canViewRequestStatus()`

### Bottleneck Detection
- **File**: `/vercel/share/v0-project/utils/approval-bottleneck.ts`
- **Functions**: `detectApprovalBottleneck()`, `formatBottleneckMessage()`

---

## ✅ Validation Checklist

Before deploying or major testing:
- [ ] Read: Complete Review (full understanding)
- [ ] Review: Visual Summary (all diagrams make sense)
- [ ] Prepare: Test Scenarios (ready to test)
- [ ] Verify: All 21 test cases can run
- [ ] Confirm: All 4 locations properly configured
- [ ] Check: Permission matrices implemented
- [ ] Test: Escalation logic working
- [ ] Validate: Audit trails capturing correctly
- [ ] Sign-off: Stakeholder approval

---

## 📞 Support & Questions

### Documentation Clarity Issues
- Review: Visual Summary first (simpler)
- Then: Complete Review (more details)
- Ask: Cross-reference other sections

### Testing Questions
- Refer to: Test Scenarios for exact steps
- Cross-check: Expected results in test case
- Compare: Against Complete Review workflows

### Workflow Questions
- Check: Complete Review → Section 20 (Summary Matrix)
- Review: Visual Summary → Relevant diagram
- Test: With Test Scenarios → Matching test case

---

## 📅 Document Maintenance

**Last Updated**: April 2026  
**Version**: 2.0 (Complete Review Package)  
**Review Frequency**: Quarterly  
**Next Review**: July 2026

**Change Log**:
- v1.0 (Jan 2026): Initial workflow documentation
- v2.0 (Apr 2026): Complete review with all three locations, comprehensive test cases

---

## 🎯 Document Completion Status

✅ **All Three Locations Covered**:
- ✅ Head Office (Central) - 2 variants (Normal & Accounts)
- ✅ Regional - Simplified workflows
- ✅ District - Streamlined workflows

✅ **All Workflow Types Documented**:
- ✅ Requisitions
- ✅ Receipts & Inspections
- ✅ Returns
- ✅ Transfers
- ✅ Allocations
- ✅ Digital Forms

✅ **Complete Test Coverage**:
- ✅ 21 test cases across all scenarios
- ✅ Edge cases covered
- ✅ Performance testing
- ✅ Permission testing

✅ **Supporting Materials**:
- ✅ Visual diagrams
- ✅ Permission matrices
- ✅ Status transitions
- ✅ Bottleneck detection
- ✅ Audit trails

---

**APPROVAL WORKFLOWS DOCUMENTATION PACKAGE COMPLETE**

This comprehensive documentation package provides everything needed to understand, implement, test, and audit the CHEMSTORE approval workflow system across all three organizational locations.

**Ready for**: Production deployment, UAT execution, training, auditing, troubleshooting

**Questions?** Refer to the relevant document using the navigation guide above.

---

*Documentation Index - Complete*  
*April 2026*  
*CHEMSTORE Project*
