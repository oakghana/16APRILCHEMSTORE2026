# QUICK REFERENCE: Requisition System CRUD Operations

## 🎯 THE FIX IN 30 SECONDS

**Problem:** Requisitions submitted by Head Office weren't showing up for approvers  
**Root Cause:** Regional Manager's fetch query used invalid Supabase syntax  
**Solution:** Fixed query logic + added missing HO statuses + added zoneId parameter  
**Status:** ✅ All four approval tiers now working

---

## 📊 CRUD MATRIX - WHAT WORKS NOW

```
                CREATE    READ     UPDATE   DELETE
District Model   ✅       ✅       ✅       ✅
Regional Model   ✅       ✅       ✅       ✅
HO Model         ✅       ✅       ✅       ✅
Central Issue    ✅       ✅       ✅       ✅
```

---

## 🔄 WHO SEES WHAT NOW

### District Officer
```
✅ SEE: pending requisitions at their location
✅ DO: approve (status → district_approved)
```

### Zonal Officer
```
✅ SEE: district_approved in their zone
✅ DO: approve (status → zonal_approved)
```

### Regional Manager
```
✅ SEE: zonal_approved (district escalations)
✅ SEE: pending (regional submissions)
✅ DO: approve (status → regional_approved)
```

### Regional Store Keeper
```
✅ SEE: regional_approved at their location
✅ DO: issue (status → issued)
```

### HOD
```
✅ SEE: pending HO requisitions
✅ DO: approve (status → hod_approved)
```

### HO Executive
```
✅ SEE: hod_approved (HO staff after HOD)
✅ SEE: zonal_approved (district escalations)
✅ SEE: account_approved (already approved by Account Head)
✅ DO: approve (status → ho_approved)
```

### Account Head
```
✅ SEE: ho_approved requisitions
✅ DO: approve (status → account_approved)
```

### HO Central Store Keeper
```
✅ SEE: account_approved, ho_approved, zonal_approved
✅ DO: issue all (status → issued)
```

---

## 🚀 QUICK TEST (2 MINUTES)

```bash
# Run automated tests
pnpm run scripts/verify-requisition-crud.mjs

# Expected: ✅ All tests passed!
```

---

## 🐛 DEBUG CHECKLIST

If something isn't showing:

- [ ] User has correct role assigned
- [ ] User is at correct location/zone/region
- [ ] Requisition status matches what role expects
- [ ] Check browser console for errors
- [ ] Look for `[v0]` debug logs

---

## 📁 DOCUMENTATION

| File | Use Case |
|------|----------|
| `CRITICAL_FIX_BEFORE_AFTER.md` | Understand the fix |
| `REQUISITION_TESTING_GUIDE.md` | Manual testing steps |
| `REQUISITION_LOADING_FIX.md` | Technical details |
| `verify-requisition-crud.mjs` | Automated testing |

---

## 🎯 STATUS

```
✅ Regional Managers can now see requisitions
✅ HO Executives see all approval statuses
✅ Zonal Officers can filter by zone
✅ All CRUD operations verified
✅ Ready for production
```

**System is FULLY OPERATIONAL** 🎉
