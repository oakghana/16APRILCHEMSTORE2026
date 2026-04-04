'use client'

import { useMemo } from 'react'
import { WorkflowHintDisplay } from './workflow-hint-display'
import {
  WorkflowType,
  LocationLevel,
  getWorkflowPath,
  getNextApproverRole,
  getWorkflowPathDisplay,
  getWorkflowProgress,
  getNextApproverDetails,
  getWorkflowDescription
} from '@/lib/workflow-routing'

interface TransactionWorkflowStatusProps {
  // Transaction details
  transactionType: WorkflowType
  locationLevel: LocationLevel
  transactionId: string
  
  // Current state
  currentStatus: string
  currentStep: number
  
  // Approval history
  previousApprovals?: Array<{
    approverName: string
    approverRole: string
    approvedAt: string
    notes?: string
  }>
  
  // Next approver (if applicable)
  nextApproverName?: string
  nextApproverRole?: string
  nextApproverDueDate?: string
  
  // Rejection (if applicable)
  rejectionReason?: string
  isRejected?: boolean
  
  // Sub-type (for transfers, etc)
  subType?: string
}

export function TransactionWorkflowStatus({
  transactionType,
  locationLevel,
  transactionId,
  currentStatus,
  currentStep,
  previousApprovals = [],
  nextApproverName,
  nextApproverRole,
  nextApproverDueDate,
  rejectionReason,
  isRejected = false,
  subType
}: TransactionWorkflowStatusProps) {
  const workflowInfo = useMemo(() => {
    const workflow = getWorkflowPath(transactionType, locationLevel, subType)
    if (!workflow) return null

    const totalSteps = workflow.totalSteps
    const pathDisplay = getWorkflowPathDisplay(workflow)
    const progress = getWorkflowProgress(currentStep, totalSteps)
    const nextApprover = nextApproverName && nextApproverRole
      ? { name: nextApproverName, role: nextApproverRole, dueDate: nextApproverDueDate }
      : getNextApproverDetails(workflow, currentStep)

    return {
      workflow,
      totalSteps,
      pathDisplay,
      progress,
      nextApprover,
      description: getWorkflowDescription(transactionType, locationLevel)
    }
  }, [transactionType, locationLevel, subType, currentStep, nextApproverName, nextApproverRole, nextApproverDueDate])

  if (!workflowInfo) {
    return <div className="text-sm text-muted-foreground">Unknown workflow configuration</div>
  }

  return (
    <div className="space-y-4">
      {/* Workflow Description */}
      <div className="text-sm text-muted-foreground bg-blue-50 border border-blue-200 rounded-lg p-3">
        <p className="font-medium text-blue-900 mb-1">📋 {workflowInfo.description}</p>
        <p className="text-xs text-blue-800">Transaction ID: {transactionId}</p>
      </div>

      {/* Main Workflow Hint Display */}
      <WorkflowHintDisplay
        transactionType={transactionType}
        currentStatus={currentStatus}
        currentStep={currentStep}
        totalSteps={workflowInfo.totalSteps}
        nextApprover={workflowInfo.nextApprover}
        previousApprovals={previousApprovals}
        workflowPath={workflowInfo.pathDisplay}
        rejectionReason={rejectionReason}
        isRejected={isRejected}
      />
    </div>
  )
}

/**
 * Helper hook to format transaction workflow status
 */
export function useTransactionWorkflow(
  transactionType: WorkflowType,
  locationLevel: LocationLevel,
  currentStep: number,
  subType?: string
) {
  return useMemo(() => {
    const workflow = getWorkflowPath(transactionType, locationLevel, subType)
    if (!workflow) return null

    return {
      totalSteps: workflow.totalSteps,
      pathDisplay: getWorkflowPathDisplay(workflow),
      progress: getWorkflowProgress(currentStep, workflow.totalSteps),
      nextApproverRole: getNextApproverRole(workflow, currentStep),
      isComplete: currentStep >= workflow.totalSteps
    }
  }, [transactionType, locationLevel, currentStep, subType])
}
