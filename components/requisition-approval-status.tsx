'use client'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react'

interface ApprovalStatus {
  hod_approval?: string
  hod_approved_at?: string
  executive_approval?: string
  executive_approved_at?: string
  account_head_approval?: string
  account_head_approved_at?: string
  status: string
}

export function RequisitionApprovalStatus({ approval }: { approval: ApprovalStatus }) {
  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'approved':
        return (
          <div className="flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <span className="text-xs font-medium text-green-600">Approved</span>
          </div>
        )
      case 'pending':
        return (
          <div className="flex items-center gap-1">
            <Clock className="h-4 w-4 text-yellow-600" />
            <span className="text-xs font-medium text-yellow-600">Pending</span>
          </div>
        )
      case 'rejected':
        return (
          <div className="flex items-center gap-1">
            <XCircle className="h-4 w-4 text-red-600" />
            <span className="text-xs font-medium text-red-600">Rejected</span>
          </div>
        )
      default:
        return (
          <div className="flex items-center gap-1">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xs font-medium text-gray-400">Not Yet</span>
          </div>
        )
    }
  }

  const isFullyApproved =
    approval.hod_approval === 'approved' &&
    approval.executive_approval === 'approved' &&
    approval.account_head_approval === 'approved'

  return (
    <Card className="p-4 bg-gradient-to-r from-slate-50 to-slate-100">
      <div className="space-y-3">
        {/* Overall Status */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Approval Flow</h3>
          <Badge
            variant={
              isFullyApproved
                ? 'default'
                : approval.status === 'rejected'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {isFullyApproved
              ? 'Fully Approved'
              : approval.status === 'rejected'
                ? 'Rejected'
                : 'Awaiting Approvals'}
          </Badge>
        </div>

        {/* Individual Approvers */}
        <div className="space-y-2">
          {/* Head of Department */}
          <div className="flex items-center justify-between p-2 bg-white rounded border border-slate-200">
            <div>
              <p className="text-sm font-medium">Head of Department (HOD)</p>
              {approval.hod_approved_at && (
                <p className="text-xs text-gray-500">
                  Approved: {new Date(approval.hod_approved_at).toLocaleString()}
                </p>
              )}
            </div>
            {getStatusBadge(approval.hod_approval || 'pending')}
          </div>

          {/* Executive */}
          <div className="flex items-center justify-between p-2 bg-white rounded border border-slate-200">
            <div>
              <p className="text-sm font-medium">Head Office Executive</p>
              {approval.executive_approved_at && (
                <p className="text-xs text-gray-500">
                  Approved: {new Date(approval.executive_approved_at).toLocaleString()}
                </p>
              )}
            </div>
            {getStatusBadge(approval.executive_approval || 'pending')}
          </div>

          {/* Accounts Head */}
          <div className="flex items-center justify-between p-2 bg-white rounded border border-slate-200">
            <div>
              <p className="text-sm font-medium">Accounts Head</p>
              {approval.account_head_approved_at && (
                <p className="text-xs text-gray-500">
                  Approved: {new Date(approval.account_head_approved_at).toLocaleString()}
                </p>
              )}
            </div>
            {getStatusBadge(approval.account_head_approval || 'pending')}
          </div>
        </div>

        {/* Info Message */}
        {!isFullyApproved && (
          <div className="p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-700">
            ℹ️ All three approvals (HOD, Executive, and Accounts Head) are required for full approval.
          </div>
        )}
      </div>
    </Card>
  )
}
