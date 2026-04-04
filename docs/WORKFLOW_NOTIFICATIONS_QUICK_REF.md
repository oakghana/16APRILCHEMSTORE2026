/**
 * QUICK REFERENCE: WORKFLOW NOTIFICATIONS & PDF RATES
 * Use this file when adding notifications to components
 * Last Updated: April 4, 2026
 */

// ═══════════════════════════════════════════════════════════════════════════
// STEP 1: ADD IMPORT AT TOP OF YOUR COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

import {
  notifyRequisitionAwaitingApproval,
  notifyRequisitionApproved,
  notifyRequisitionRejected,
  notifyInspectionScheduled,
  notifyInspectionPending,
  notifyInspectionCompleted,
  notifyBatchesReadyForInspection,
  notifyMaterialReturnSubmitted,
  notifyMaterialReturnAwaitingReceipt,
  notifyMaterialReturnAwaitingExecutive,
  notifyMaterialReturnCompleted,
  notifyPreparationRateSubmitted,
  notifyPreparationRateAwaitingStorekeeper,
  notifyPreparationRateApproved,
  notifyPreparationRateRejected,
  notifyPDFGenerating,
  notifyPDFGenerated,
  notifyPDFGenerationFailed,
  notifyYourApprovalNeeded,
} from '@/lib/workflow-notifications'

// ═══════════════════════════════════════════════════════════════════════════
// STEP 2: USE IN YOUR CODE - EXAMPLES
// ═══════════════════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 1: REQUISITION APPROVAL WORKFLOW
// ─────────────────────────────────────────────────────────────────────────

async function handleRequisitionStatusChange(requisition: any, newStatus: string) {
  if (newStatus === 'awaiting_approval') {
    // Show who needs to approve
    const nextApprover = getNextApprovalRole(requisition)
    notifyRequisitionAwaitingApproval(
      requisition.requisition_number,
      nextApprover // e.g., "District Officer", "Executive", "Account Head"
    )
  } else if (newStatus === 'approved') {
    notifyRequisitionApproved(requisition.requisition_number)
  } else if (newStatus === 'rejected') {
    notifyRequisitionRejected(
      requisition.requisition_number,
      requisition.rejection_reason
    )
  }
}

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 2: INSPECTION WORKFLOW
// ─────────────────────────────────────────────────────────────────────────

async function handleInspectionStatusChange(inspection: any) {
  const { status, request_number, scheduled_date, ho_storekeeper_confirmed_at } = inspection

  if (status === 'scheduled') {
    notifyInspectionScheduled(request_number, scheduled_date)
  }

  if (status === 'pending' && !ho_storekeeper_confirmed_at && isHOStorekeeper()) {
    // HO Storekeeper needs to confirm goods receipt
    notifyInspectionPending(request_number)
  }

  if (status === 'completed') {
    notifyInspectionCompleted(request_number)
  }
}

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 3: MATERIAL RETURN WORKFLOW
// ─────────────────────────────────────────────────────────────────────────

async function handleMaterialReturn(returnRequest: any) {
  if (returnRequest.status === 'submitted') {
    notifyMaterialReturnSubmitted(returnRequest.request_number)
  }

  if (returnRequest.status === 'awaiting_receipt' && isHOStorekeeper()) {
    // HO Storekeeper needs to confirm receipt
    notifyMaterialReturnAwaitingReceipt(returnRequest.request_number)
  }

  if (returnRequest.status === 'awaiting_executive' && isHOExecutive()) {
    // HO Executive needs to complete/execute
    notifyMaterialReturnAwaitingExecutive(returnRequest.request_number)
  }

  if (returnRequest.status === 'completed') {
    notifyMaterialReturnCompleted(returnRequest.request_number)
  }
}

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 4: PREPARATION RATE WORKFLOW
// ─────────────────────────────────────────────────────────────────────────

async function handlePreparationRate(rate: any) {
  if (rate.status === 'submitted') {
    notifyPreparationRateSubmitted(rate.batch_number)
  }

  if (rate.status === 'pending_confirmation' && isHOStorekeeper()) {
    // HO Storekeeper needs to confirm the rate
    notifyPreparationRateAwaitingStorekeeper(rate.batch_number)
  }

  if (rate.status === 'approved') {
    notifyPreparationRateApproved(rate.batch_number)
  }

  if (rate.status === 'rejected') {
    notifyPreparationRateRejected(
      rate.batch_number,
      rate.rejection_reason || 'Please review and resubmit'
    )
  }
}

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 5: PDF GENERATION
// ─────────────────────────────────────────────────────────────────────────

async function downloadStoreReceiptPDF(voucherId: number) {
  const toastId = notifyPDFGenerating('Store Receipt Voucher')

  try {
    // Fetch data
    const voucherData = await fetchStoreReceiptData(voucherId)

    // Generate PDF
    const pdf = generateStoreReceiptVoucherPDF(voucherData)

    // Download
    downloadPDF(pdf, `Receipt-${voucherId}.pdf`)

    // Notify success
    notifyPDFGenerated(toastId, 'Store Receipt Voucher')
  } catch (error: any) {
    notifyPDFGenerationFailed(
      toastId,
      'Store Receipt Voucher',
      error.message
    )
  }
}

// ─────────────────────────────────────────────────────────────────────────
// SCENARIO 6: DASHBOARD PENDING ACTIONS (LOAD ON MOUNT)
// ─────────────────────────────────────────────────────────────────────────

useEffect(() => {
  async function loadPendingActions() {
    const user = getCurrentUser()

    if (isHOStorekeeper(user)) {
      // Get pending inspections needing confirmation
      const pendingInspections = await fetchInspections({ status: 'pending' })
      if (pendingInspections.length > 0) {
        notifyInspectionPending(pendingInspections[0].request_number)
      }

      // Get pending preparation rates
      const pendingRates = await fetchPreparationRates({ status: 'pending_confirmation' })
      if (pendingRates.length > 0) {
        notifyPreparationRateAwaitingStorekeeper(pendingRates[0].batch_number)
      }
    }

    if (isApprover(user)) {
      // Get requisitions awaiting their approval
      const awaiting = await fetchRequisitions({ awaiting_approval_by: user.id })
      if (awaiting.length > 0) {
        awaiting.forEach(req => {
          notifyRequisitionAwaitingApproval(
            req.requisition_number,
            user.role
          )
        })
      }
    }
  }

  loadPendingActions()
}, [])

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS (Add these to your utils or use existing ones)
// ═══════════════════════════════════════════════════════════════════════════

function isHOStorekeeper(): boolean {
  const user = getCurrentUser()
  return user?.role?.toLowerCase().includes('storekeeper') ||
         user?.department?.toLowerCase().includes('central store')
}

function isHOExecutive(): boolean {
  const user = getCurrentUser()
  return user?.role?.toLowerCase().includes('executive') ||
         user?.role?.toLowerCase().includes('head office')
}

function isApprover(): boolean {
  const user = getCurrentUser()
  return ['executive', 'account_head', 'officer', 'supervisor']
    .some(role => user?.role?.toLowerCase().includes(role))
}

// ═══════════════════════════════════════════════════════════════════════════
// COMMON MISTAKES TO AVOID
// ═══════════════════════════════════════════════════════════════════════════

// ❌ WRONG - Calling notification for every item in a list
data.forEach(item => {
  notifyYourApprovalNeeded('Item', item.id, 'Approver')
  // This shows 100+ toasts if there are 100 items!
})

// ✓ RIGHT - Show one notification for all items
if (data.length > 0) {
  notifyYourApprovalNeeded(
    `${data.length} items`,
    'Need your review',
    'Approver'
  )
}

// ❌ WRONG - Not handling async notification
async function saveData() {
  notifyPDFGenerating('Document')  // This is sync but PDF generation is async!
  const pdf = await generatePDF()
}

// ✓ RIGHT - Store toast ID and update when async completes
async function saveData() {
  const toastId = notifyPDFGenerating('Document')
  try {
    const pdf = await generatePDF()
    notifyPDFGenerated(toastId, 'Document')
  } catch (error) {
    notifyPDFGenerationFailed(toastId, 'Document', error.message)
  }
}

// ════════════════════════════════════════════════════════════════════════════
// QUICK CHECKLIST BEFORE COMMITTING
// ════════════════════════════════════════════════════════════════════════════

/*
 * □ Imported notification functions from '@/lib/workflow-notifications'
 * □ Called appropriate notification when status changes
 * □ Notification shown at the right time (not too early/late)
 * □ For async operations (PDF), storing toastId and updating on completion
 * □ For list operations, showing one notification for group, not per item
 * □ Tested that toast appears in browser
 * □ Checked console for any errors
 * □ No duplicate notifications for same action
 * □ Notification message is clear and actionable
 * □ Toast duration appropriate (3s for success, 5s+ for actions needed)
 * □ No hardcoded role checks (use helper functions instead)
 */
