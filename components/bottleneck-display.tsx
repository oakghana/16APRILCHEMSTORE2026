'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, Clock, User, CheckCircle2, Hourglass } from "lucide-react"
import { detectApprovalBottleneck, getPendingApprovers, formatBottleneckMessage, ApprovalBottleneck } from "@/utils/approval-bottleneck"

interface BottleneckIndicatorProps {
  request: any
  userRole?: string
}

/**
 * Display component that shows who is holding back a request
 * Displays bottleneck approver, delay duration, and SLA status
 */
export function BottleneckIndicator({ request, userRole = '' }: BottleneckIndicatorProps) {
  const bottleneck = detectApprovalBottleneck(request, userRole)

  if (!bottleneck) {
    return (
      <div className="flex items-center gap-2 text-xs text-green-700 font-medium bg-green-50 px-2.5 py-1.5 rounded-md">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>All approvals complete</span>
      </div>
    )
  }

  const isOverSLA = bottleneck.isOverSLA
  const bgColor = isOverSLA ? 'bg-red-50' : 'bg-amber-50'
  const textColor = isOverSLA ? 'text-red-700' : 'text-amber-700'
  const borderColor = isOverSLA ? 'border-red-200' : 'border-amber-200'

  return (
    <Alert className={`${borderColor} ${bgColor} border`}>
      <div className="flex items-start gap-2">
        {isOverSLA ? (
          <AlertCircle className={`h-4 w-4 ${textColor} mt-0.5 shrink-0`} />
        ) : (
          <Hourglass className={`h-4 w-4 ${textColor} mt-0.5 shrink-0`} />
        )}
        <div className="flex-1">
          <AlertDescription className={textColor}>
            <div className="font-semibold">{formatBottleneckMessage(bottleneck)}</div>
            {isOverSLA && (
              <div className="text-xs mt-1 font-medium">⚠️ SLA Exceeded - {bottleneck.delayHours - bottleneck.slaHours}h over limit</div>
            )}
          </AlertDescription>
        </div>
      </div>
    </Alert>
  )
}

interface ApprovalChainDisplayProps {
  request: any
  compact?: boolean
}

/**
 * Shows full approval chain with completed steps and pending approvers
 */
export function ApprovalChainDisplay({ request, compact = false }: ApprovalChainDisplayProps) {
  const bottleneck = detectApprovalBottleneck(request, '')
  const pendingApprovers = getPendingApprovers(request)
  const requestType = request.request_type || 'unknown'

  let approvalChain: any[] = []

  if (requestType === 'ho_staff_requisition') {
    approvalChain = [
      { role: 'HOD', field: 'hod_approval', approvedAt: request.hod_approved_at, approverName: request.hod_id },
      { role: 'HO Executive', field: 'head_office_executive_approval', approvedAt: request.head_office_executive_approved_at, approverName: request.executive_id },
      { role: 'Account Head', field: 'head_office_account_head_approval', approvedAt: request.head_office_account_head_approved_at, approverName: request.account_head_id },
    ]
  } else if (requestType === 'regional_requisition') {
    approvalChain = [
      { role: 'Regional Manager', field: 'regional_manager_approval', approvedAt: request.regional_manager_approved_at, approverName: request.regional_manager_id },
      { role: 'Regional Store Keeper', field: 'regional_store_keeper_approval', approvedAt: request.regional_store_keeper_approved_at, approverName: request.regional_store_keeper_id },
    ]
  } else if (requestType === 'district_requisition') {
    approvalChain = [
      { role: 'District Officer', field: 'district_officer_approval', approvedAt: request.district_officer_approved_at, approverName: request.district_officer_id },
      { role: 'District Store Keeper', field: 'district_store_keeper_approval', approvedAt: request.district_store_keeper_approved_at, approverName: request.district_store_keeper_id },
    ]
  }

  if (compact) {
    return (
      <div className="flex flex-wrap gap-1">
        {approvalChain.map(step => (
          <Badge
            key={step.role}
            variant={step.approverName ? 'secondary' : 'outline'}
            className={step.approverName ? 'bg-green-100 text-green-700 border-green-200' : ''}
          >
            {step.approverName ? '✓' : '◯'} {step.role}
          </Badge>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {approvalChain.map((step, idx) => {
        const isApproved = step.approverName !== null
        const isCurrentBottleneck = bottleneck?.approverRole === step.role

        return (
          <div key={step.role} className="flex items-start gap-3">
            <div className="flex flex-col items-center">
              <div className={`rounded-full p-1.5 ${isApproved ? 'bg-green-100' : 'bg-gray-100'}`}>
                {isApproved ? (
                  <CheckCircle2 className="h-4 w-4 text-green-700" />
                ) : isCurrentBottleneck ? (
                  <Hourglass className="h-4 w-4 text-amber-600 animate-pulse" />
                ) : (
                  <Clock className="h-4 w-4 text-gray-500" />
                )}
              </div>
              {idx < approvalChain.length - 1 && <div className="h-6 border-l-2 border-gray-300 my-1" />}
            </div>
            <div className="flex-1 pt-1">
              <div className="font-medium text-sm">{step.role}</div>
              {isApproved ? (
                <div className="text-xs text-green-700">
                  Approved {step.approvedAt && `on ${new Date(step.approvedAt).toLocaleDateString()}`}
                </div>
              ) : isCurrentBottleneck ? (
                <div className="text-xs text-amber-700 font-medium">⏳ Pending - awaiting response</div>
              ) : (
                <div className="text-xs text-gray-500">Awaiting previous approval</div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

interface ApprovalStatsProps {
  requests: any[]
}

/**
 * Shows summary stats of approval bottlenecks across multiple requests
 */
export function ApprovalBottleneckStats({ requests }: ApprovalStatsProps) {
  let totalBottlenecks = 0
  let overSLA = 0
  let bottleneckedApprovers: Record<string, number> = {}

  requests.forEach(req => {
    const bottleneck = detectApprovalBottleneck(req, '')
    if (bottleneck) {
      totalBottlenecks++
      if (bottleneck.isOverSLA) overSLA++
      bottleneckedApprovers[bottleneck.approverRole] = (bottleneckedApprovers[bottleneck.approverRole] || 0) + 1
    }
  })

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Bottlenecked Requests</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalBottlenecks}</div>
          <p className="text-xs text-muted-foreground">awaiting approval</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-red-700">SLA Breaches</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-red-600">{overSLA}</div>
          <p className="text-xs text-red-600">24h SLA exceeded</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Top Bottleneck</CardTitle>
        </CardHeader>
        <CardContent>
          {Object.keys(bottleneckedApprovers).length > 0 ? (
            <>
              <div className="text-lg font-bold">
                {Object.entries(bottleneckedApprovers).sort(([, a], [, b]) => b - a)[0][0]}
              </div>
              <p className="text-xs text-muted-foreground">
                {Object.entries(bottleneckedApprovers).sort(([, a], [, b]) => b - a)[0][1]} requests blocked
              </p>
            </>
          ) : (
            <div className="text-sm text-green-700 font-medium">✓ No bottlenecks</div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
