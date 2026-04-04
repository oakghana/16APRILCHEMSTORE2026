'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertTriangle, CheckCircle2, Clock, ChevronRight, User, Calendar } from 'lucide-react'

interface WorkflowHintProps {
  transactionType: 'requisition' | 'restock' | 'transfer' | 'return'
  currentStatus: string
  currentStep: number
  totalSteps: number
  nextApprover?: {
    name: string
    role: string
    dueDate?: string
  }
  previousApprovals?: Array<{
    approverName: string
    approverRole: string
    approvedAt: string
    notes?: string
  }>
  workflowPath: string[]
  rejectionReason?: string
  isRejected?: boolean
}

const STEP_LABELS: Record<string, Record<number, string>> = {
  requisition: {
    1: 'Created',
    2: 'HOD/RM Review',
    3: 'Executive Approval',
    4: 'Accounts/SK Review',
    5: 'Issued'
  },
  restock: {
    1: 'Created',
    2: 'Regional Manager Review',
    3: 'HO Executive Review',
    4: 'Source Assignment',
    5: 'Issued'
  },
  transfer: {
    1: 'Initiated',
    2: 'Regional Manager Approval',
    3: 'HO Executive Approval',
    4: 'District Officer Confirmation',
    5: 'Completed'
  },
  return: {
    1: 'Created',
    2: 'Department Review',
    3: 'HO Executive Approval',
    4: 'Received at HO',
    5: 'Disposition Assigned'
  }
}

export function WorkflowHintDisplay({
  transactionType,
  currentStatus,
  currentStep,
  totalSteps,
  nextApprover,
  previousApprovals = [],
  workflowPath,
  rejectionReason,
  isRejected = false
}: WorkflowHintProps) {
  const progressPercent = (currentStep / totalSteps) * 100
  const stepLabel = STEP_LABELS[transactionType]?.[currentStep] || `Step ${currentStep}`

  return (
    <div className="space-y-3">
      {/* Alert Box - Shows who needs to act */}
      {isRejected ? (
        <Alert variant="destructive" className="border-red-300 bg-red-50">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <span className="font-semibold">Request Rejected</span>
            {rejectionReason && <p className="text-sm mt-1">{rejectionReason}</p>}
            <p className="text-sm mt-2">Action required: Review feedback and resubmit if applicable</p>
          </AlertDescription>
        </Alert>
      ) : nextApprover ? (
        <Alert className="border-amber-300 bg-amber-50">
          <Clock className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-900">
            <span className="font-semibold">⏳ Pending Action Required</span>
            <p className="text-sm mt-1">
              <strong>{nextApprover.name}</strong> ({nextApprover.role}) needs to approve
              {nextApprover.dueDate && ` by ${nextApprover.dueDate}`}
            </p>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert className="border-green-300 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-900">
            <span className="font-semibold">✓ Workflow Complete</span>
            <p className="text-sm mt-1">All approvals obtained. Request is ready for execution.</p>
          </AlertDescription>
        </Alert>
      )}

      {/* Status Card */}
      <Card className="border-l-4 border-l-blue-500">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Workflow Status</CardTitle>
              <CardDescription className="text-sm">{stepLabel}</CardDescription>
            </div>
            <Badge
              variant="outline"
              className={
                isRejected
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : currentStep === totalSteps
                    ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
              }
            >
              Step {currentStep} of {totalSteps}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium">Progress</span>
              <span className="text-muted-foreground">{Math.round(progressPercent)}%</span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  isRejected ? 'bg-red-500' : currentStep === totalSteps ? 'bg-green-500' : 'bg-blue-500'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Workflow Path */}
          <div className="flex items-center gap-2 text-sm flex-wrap">
            {workflowPath.map((step, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="text-xs font-medium px-2 py-1 rounded bg-gray-100">{step}</div>
                {idx < workflowPath.length - 1 && <ChevronRight className="h-4 w-4 text-gray-400" />}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Previous Approvals */}
      {previousApprovals.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Previous Approvals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {previousApprovals.map((approval, idx) => (
                <div key={idx} className="flex items-start gap-3 pb-2 border-b last:border-b-0">
                  <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">
                      {approval.approverName}
                      <span className="text-muted-foreground text-xs ml-1">({approval.approverRole})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{approval.approvedAt}</p>
                    {approval.notes && <p className="text-xs mt-1 italic">{approval.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Next Approver Details */}
      {nextApprover && !isRejected && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <User className="h-4 w-4" />
              Awaiting Action From
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <p className="font-semibold text-sm">{nextApprover.name}</p>
                <p className="text-xs text-muted-foreground">{nextApprover.role}</p>
              </div>
              {nextApprover.dueDate && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="h-3 w-3" />
                  {nextApprover.dueDate}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
