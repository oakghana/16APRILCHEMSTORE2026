# Research Staff Dashboard - Setup & Configuration Guide

## Quick Start for Research Staff

### Accessing the Research Dashboard
1. Login to CHEMSTORE with "Research Staff" role
2. Main dashboard will show "Research Dashboard" tab
3. Click the tab to access the research interface

### Dashboard Tabs

#### 1. All Batches Tab
- **View:** All batch inspections awaiting research input
- **Action:** Click any batch to view details and add chemical rates
- **Filter:** By status (pending, approved, completed, rejected)
- **Search:** Find specific batches by number or chemical name

#### 2. Chemical Rate History Tab
- **View:** Complete history of chemical rates provided by research
- **Data Shown:**
  - Preparation rates (g/L, mg/L, %, ppm)
  - Concentration percentages
  - Dilution ratios
  - Application methods
  - Dates provided
- **Download:** All historical data in Excel format

#### 3. Reports Tab
- **Generate PDF:** Scientific report with all batch and rate information
- **Generate Excel:** Detailed analysis spreadsheet
- **Filters:** By date range, chemical type, batch status
- **Download:** Reports saved locally

### Adding Chemical Rate Information

#### Form Fields

**Basic Chemical Info (Auto-filled):**
- Batch Number
- Chemical Name
- Quantity

**Research Input Fields:**
- **Preparation Rate** - Enter numerical value
- **Rate Unit** - Select: g/L, mg/L, %, ppm, ml/L, or other
- **Concentration %** - Percentage of active ingredient
- **Dilution Ratio** - Format: 1:10, 1:50, 1:100, etc.
- **Recommended Volume/Hectare** - Liters or ml per hectare
- **Application Method** - Select from dropdown:
  - Spray
  - Soil Application
  - Foliar
  - Systemic
  - Irrigation
  - Other
- **Research Notes** - Technical notes, observations, findings
- **Remarks** - Any additional comments

### Saving and Submitting

**Draft Save:**
- Click "Save as Draft" to save without submitting
- Can edit later before final submission
- Draft shown with "Draft" badge in list

**Submit for Approval:**
- Click "Submit" to finalize entry
- Once submitted, cannot edit without re-opening
- Moves to pending approval status

**Edit Existing Record:**
- Click edit icon on any saved record
- Make changes in modal form
- Save changes
- Submit again if needed

### Report Generation

#### Generate PDF Report
1. Click "Generate PDF Report" button
2. Select date range (optional)
3. Choose to include/exclude specific batches
4. Click "Generate" - report downloads automatically
5. Report includes:
   - All batch details
   - Chemical rates provided
   - Research notes
   - Approval status
   - Scientist signatures section

#### Generate Excel Report
1. Click "Generate Excel Report" button
2. Select data to include (batches, rates, approvals)
3. Click "Generate" - spreadsheet downloads
4. Excel includes multiple sheets:
   - Summary with statistics
   - Detailed batch records
   - Rate analysis and trends
   - Approval timeline
   - Raw data for further analysis

### Dashboard Statistics

**Summary Cards Show:**
- Total Batches Reviewed
- Pending Research Records
- Completed and Approved Records
- Average Chemical Rates (by type)
- Last 30 Days Activity

### Keyboard Shortcuts
- `Ctrl+S` - Save form
- `Ctrl+Enter` - Submit form
- `Ctrl+P` - Print/PDF
- `Ctrl+E` - Export Excel

### Common Tasks

#### View Batch Details
1. Go to "All Batches" tab
2. Search or scroll to find batch
3. Click batch card
4. View full batch information
5. Click "Add Research Data" to input rates

#### Compare Rate Changes
1. Go to "Chemical Rate History" tab
2. Select a chemical from dropdown
3. View all historical rates for that chemical
4. Rates shown in chronological order
5. Can see trends (increasing, decreasing, stable)

#### Approve Batch (if supervisor)
1. Review research data entered
2. Check all required fields completed
3. Click "Approve" button
4. Add supervisor notes if needed
5. Click "Confirm Approval"
6. Batch moves to approved status

#### Reject Batch (if supervisor)
1. Review research data
2. If issues found, click "Reject"
3. Add rejection reason in modal
4. Click "Reject Batch"
5. Sends back to research staff for correction

### Best Practices

**Data Entry:**
- Enter rates in consistent units (document your unit choice)
- Use detailed notes for unusual findings
- Include date and time if available
- Attach any reference documents or photos

**Rate Calculation:**
- Double-check concentration calculations
- Verify dilution ratios are practical
- Ensure volume per hectare is reasonable for equipment
- Cross-reference with similar chemicals

**Report Generation:**
- Generate weekly/monthly reports for records
- Save reports with descriptive filenames
- Include report date in filename
- Backup Excel files for analysis

**Workflow:**
- Check dashboard daily for pending batches
- Complete entries within 48 hours of batch receipt
- Submit promptly to avoid bottlenecks
- Communicate delays with supervisor

### Database Information

All data is stored in secure Supabase database with:
- Automatic backups daily
- Encryption at rest
- Row-level security per user
- Complete audit trail
- Version history tracking

### Export Options

**PDF Export Includes:**
- High-quality formatting
- Company branding
- Professional layout
- Signatures section
- Watermark with "CONFIDENTIAL" option

**Excel Export Includes:**
- Multiple worksheets
- Charts and graphs
- Pivot table templates
- Data validation
- Conditional formatting

### Troubleshooting

#### Form Won't Save
- Check internet connection
- Verify all required fields filled
- Try browser refresh (F5)
- Check browser console for errors

#### Reports Won't Generate
- Ensure data is submitted (not draft)
- Check browser has pop-up window capability
- Try different browser
- Clear browser cache

#### Can't See Dashboard Tab
- Verify your user role is "Research Staff"
- Logout and login again
- Check with administrator
- Clear session cache

#### Data Missing from Report
- Ensure records are submitted (not draft)
- Check date range in report filter
- Verify batch status is correct
- Try regenerating report

### Support

**For Technical Issues:**
- Contact System Administrator
- Provide screenshot of error
- Include timestamp of issue
- Describe what you were doing

**For Training:**
- Ask supervisor for walkthrough
- Review this guide thoroughly
- Request demo from administrator
- Join monthly training sessions

### Security Notes

- Never share login credentials
- Logout after each session
- Don't store passwords in documents
- Report suspicious activity
- Use strong passwords (12+ characters)

---

**Last Updated:** April 2, 2026
**Version:** 1.0
**For Support:** Contact QCC IT Department
