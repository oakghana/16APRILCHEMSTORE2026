'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertTriangle, CheckCircle2, Clock, ChevronRight, User, Calendar, ArrowRight } from 'lucide-react'

interface WorkflowHintProps {
  transactionId: string
  transactionType: 'requisition' | 'restock' | 'transfer' | 'return'
  locationLevel: 'head_office' | 'regional' | 'district' | 'zonal'
  currentStatus: string
  currentStep: number
  totalSteps: number
  flowName: string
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

/**
 * WorkflowHintDisplay Component
 * 
 * Displays on every transaction showing:
 * - Next Approver Alert (who needs to act)
 * - Progress Bar (visual completion)
 * - Previous Approvals (who approved and when)
 * - Rejection Details (if applicable)
 * - Workflow Path (complete approval chain)
 */
export function WorkflowHintDisplay({
  transactionId,
  transactionType,
  locationLevel,
  currentStatus,
  currentStep,
  totalSteps,
  flowName,
  nextApprover,
  previousApprovals = [],
  workflowPath,
  rejectionReason,
  isRejected = false
}: WorkflowHintProps) {
  const progressPercent = (currentStep / totalSteps) * 100
  const isComplete = currentStep >= totalSteps

  return (
    <div className="space-y-3 w-full">
      {/* Transaction ID and Workflow Name */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">Transaction:</span> {transactionId}
        </div>
        <Badge variant="secondary" className="text-xs">
          {flowName}
        </Badge>
      </div>

      {/* Alert Box - Shows who needs to act or completion status */}
      {isRejected ? (
        <Alert variant="destructive" className="border-red-300 bg-red-50">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="text-red-900">
            <span className="font-semibold block">Request Rejected</span>
            {rejectionReason && <p className="text-sm mt-1">{rejectionReason}</p>}
            <p className="text-sm mt-2">Action: Review feedback and resubmit if applicable</p>
          </AlertDescription>
        </Alert>
      ) : nextApprover ? (
        <Alert className="border-purple-300 bg-purple-50">
          <Clock className="h-4 w-4 text-purple-600" />
          <AlertDescription className="text-purple-900">
            <span className="font-semibold block">⏳ Next Approver Alert</span>
            <div className="mt-2 flex items-start gap-2">
              <div>
                <p className="font-semibold text-sm">{nextApprover.name}</p>
                <p className="text-xs text-purple-800">{nextApprover.role}</p>
                {nextApprover.dueDate && (
                  <p className="text-xs mt-1">Due: {nextApprover.dueDate}</p>
                )}
              </div>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert className="border-green-300 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-900">
            <span className="font-semibold">✓ Workflow Complete</span>
            <p className="text-sm mt-1">All approvals obtained. Ready for execution/issuance.</p>
          </AlertDescription>
        </Alert>
      )}

      {/* Main Workflow Status Card */}
      <Card className="border-l-4 border-l-blue-500">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Workflow Status</CardTitle>
              <CardDescription className="text-xs">
                {locationLevel.charAt(0).toUpperCase() + locationLevel.slice(1)} Level • {flowName}
              </CardDescription>
            </div>
            <Badge
              className={
                isRejected
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : isComplete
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
            <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  isRejected ? 'bg-red-500' : isComplete ? 'bg-green-500' : 'bg-blue-500'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Workflow Path - Full Approval Chain */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Approval Chain:</p>
            <div className="flex items-center gap-1 text-xs flex-wrap">
              {workflowPath.map((step, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <div className={`px-2 py-1 rounded text-xs font-medium ${
                    idx < currentStep 
                      ? 'bg-green-100 text-green-800' 
                      : idx === currentStep - 1 
                      ? 'bg-blue-100 text-blue-800 ring-1 ring-blue-400'
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {step}
                  </div>
                  {idx < workflowPath.length - 1 && <ArrowRight className="h-3 w-3 text-gray-400" />}
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Previous Approvals Timeline */}
      {previousApprovals.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Previous Approvals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {previousApprovals.map((approval, idx) => (
                <div key={idx} className="flex items-start gap-3 pb-2 border-b last:border-b-0">
                  <div className="flex-shrink-0 mt-0.5">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{approval.approverName}</p>
                      <span className="text-xs text-muted-foreground">({approval.approverRole})</span>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {approval.approvedAt}
                    </p>
                    {approval.notes && (
                      <p className="text-xs text-muted-foreground italic mt-1">"{approval.notes}"</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Current Step Awaiting Action */}
      {nextApprover && !isRejected && (
        <Card className="border-amber-200 bg-amber-50 border-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <User className="h-4 w-4" />
              Awaiting Action From
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between items-start gap-3">
              <div>
                <p className="font-semibold text-sm">{nextApprover.name}</p>
                <p className="text-xs text-muted-foreground font-medium">{nextApprover.role}</p>
              </div>
              {nextApprover.dueDate && (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Due by:</p>
                  <p className="text-sm font-semibold">{nextApprover.dueDate}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
