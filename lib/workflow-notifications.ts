/**
 * WORKFLOW ACTION NOTIFICATIONS
 * Ensures users are notified when they have pending actions
 * 
 * This file provides consolidated toast notifications for workflow states
 * Used by: requisitions, approvals, inspections, material returns, etc.
 */

import { toast } from 'sonner'

// ─────────────────────────────────────────────────────────────────
// REQUISITION WORKFLOW NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyRequisitionAwaitingApproval(requisitionNumber: string, approverRole: string) {
  toast.info(`Requisition ${requisitionNumber} awaiting ${approverRole} approval`, {
    description: 'Check your approvals queue',
    duration: 5000,
  })
}

export function notifyRequisitionApproved(requisitionNumber: string) {
  toast.success(`Requisition ${requisitionNumber} approved`, {
    duration: 3000,
  })
}

export function notifyRequisitionRejected(requisitionNumber: string, reason: string) {
  toast.error(`Requisition ${requisitionNumber} rejected`, {
    description: reason || 'Check your notifications',
    duration: 5000,
  })
}

// ─────────────────────────────────────────────────────────────────
// INSPECTION WORKFLOW NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyInspectionScheduled(inspectionRequestNumber: string, scheduledDate: string) {
  toast.info(`Inspection ${inspectionRequestNumber} scheduled for ${scheduledDate}`, {
    description: 'HO Central Stores Keeper will receive the goods',
    duration: 5000,
  })
}

export function notifyInspectionPending(inspectionRequestNumber: string) {
  toast.info(`Inspection ${inspectionRequestNumber} pending your confirmation`, {
    description: 'Action needed: Confirm receipt of goods',
    duration: 5000,
  })
}

export function notifyInspectionCompleted(inspectionRequestNumber: string) {
  toast.success(`Inspection ${inspectionRequestNumber} completed`, {
    description: 'All batches inspected',
    duration: 3000,
  })
}

export function notifyBatchesReadyForInspection(batchCount: number) {
  toast.info(`${batchCount} batch(es) ready for inspection`, {
    description: 'Start inspection process',
    duration: 5000,
  })
}

// ─────────────────────────────────────────────────────────────────
// MATERIAL RETURN WORKFLOW NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyMaterialReturnSubmitted(returnNumber: string) {
  toast.success(`Material return ${returnNumber} submitted`, {
    description: 'HO Central Stores Keeper will process receipt',
    duration: 3000,
  })
}

export function notifyMaterialReturnAwaitingReceipt(returnNumber: string) {
  toast.info(`Material return ${returnNumber} awaiting receipt confirmation`, {
    description: 'Action needed: HO Central Stores Keeper to confirm receipt',
    duration: 5000,
  })
}

export function notifyMaterialReturnAwaitingExecutive(returnNumber: string) {
  toast.info(`Material return ${returnNumber} awaiting HO Executive review`, {
    description: 'Action needed: Head Office Executive to approve/complete',
    duration: 5000,
  })
}

export function notifyMaterialReturnCompleted(returnNumber: string) {
  toast.success(`Material return ${returnNumber} completed`, {
    description: 'Stock reconciled and tally cards updated',
    duration: 3000,
  })
}

// ─────────────────────────────────────────────────────────────────
// BATCH PREPARATION RATE NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyPreparationRateSubmitted(batchNumber: string) {
  toast.success(`Preparation rate for batch ${batchNumber} submitted`, {
    description: 'Awaiting storekeeper confirmation',
    duration: 3000,
  })
}

export function notifyPreparationRateAwaitingStorekeeper(batchNumber: string) {
  toast.info(`Preparation rate for batch ${batchNumber} awaiting storekeeper confirmation`, {
    description: 'Action needed: HO Central Stores Keeper to confirm rate',
    duration: 5000,
  })
}

export function notifyPreparationRateApproved(batchNumber: string) {
  toast.success(`Preparation rate for batch ${batchNumber} approved by storekeeper`, {
    duration: 3000,
  })
}

export function notifyPreparationRateRejected(batchNumber: string, reason: string) {
  toast.error(`Preparation rate for batch ${batchNumber} rejected`, {
    description: reason || 'Please review and resubmit',
    duration: 5000,
  })
}

// ─────────────────────────────────────────────────────────────────
// GENERAL ACTION NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyYourApprovalNeeded(itemType: string, itemNumber: string, role: string) {
  toast.info(`Your approval needed`, {
    title: `${itemType} ${itemNumber}`,
    description: `As ${role}, you need to review and approve this request`,
    duration: 5000,
  })
}

export function notifyActionCompleted(action: string, description?: string) {
  toast.success(action, {
    description: description || 'Operation completed successfully',
    duration: 3000,
  })
}

export function notifyActionFailed(action: string, error: string) {
  toast.error(action, {
    description: error || 'Please try again or contact support',
    duration: 5000,
  })
}

// ─────────────────────────────────────────────────────────────────
// BATCH NOTIFICATION HELPER
// Used when showing multiple pending actions to a user
// ─────────────────────────────────────────────────────────────────

export function notifyMultiplePendingActions(actionList: Array<{ type: string; count: number }>) {
  const message = actionList.map(a => `${a.count} ${a.type}`).join(', ')
  toast.info(`${actionList.length} pending action(s)`, {
    description: `You have: ${message}`,
    duration: 6000,
  })
}

// ─────────────────────────────────────────────────────────────────
// PDF GENERATION NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────

export function notifyPDFGenerating(documentType: string) {
  return toast.loading(`Generating ${documentType}...`, {
    duration: Infinity,
  })
}

export function notifyPDFGenerated(toastId: string, documentType: string) {
  toast.dismiss(toastId)
  toast.success(`${documentType} generated and downloading`, {
    duration: 3000,
  })
}

export function notifyPDFGenerationFailed(toastId: string, documentType: string, error: string) {
  toast.dismiss(toastId)
  toast.error(`Failed to generate ${documentType}`, {
    description: error || 'Please try again',
    duration: 5000,
  })
}
