'use client'

import React, { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CheckCircle2, Clock, AlertCircle, ChevronRight, User, Calendar } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface WorkflowStep {
  role: string
  displayName: string
  status: 'pending' | 'approved' | 'rejected'
  approvedAt?: string
  approverName?: string
  notes?: string
}

interface RequestWorkflowStatusProps {
  requisitionId?: number
  requestType?: 'chemical_requisition' | 'restock_request'
  className?: string
}

export function RequestWorkflowStatus({
  requisitionId,
  requestType = 'chemical_requisition',
  className = '',
}: RequestWorkflowStatusProps) {
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[]>([])
  const [currentStatus, setCurrentStatus] = useState<string>('pending')
  const [nextApprover, setNextApprover] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    if (!requisitionId) return
    fetchWorkflowStatus()
  }, [requisitionId, requestType])

  const fetchWorkflowStatus = async () => {
    try {
      setLoading(true)

      if (requestType === 'chemical_requisition') {
        const { data: req } = await supabase
          .from('chemical_requisitions')
          .select('*')
          .eq('id', requisitionId)
          .single()

        if (req) {
          const steps = buildChemicalRequisitionWorkflow(req)
          setWorkflowSteps(steps)
          setCurrentStatus(req.status || 'pending')
          findNextApprover(req, steps)
        }
      } else if (requestType === 'restock_request') {
        const { data: req } = await supabase
          .from('stock_restock_requests')
          .select('*')
          .eq('id', requisitionId)
          .single()

        if (req) {
          const steps = buildRestockRequestWorkflow(req)
          setWorkflowSteps(steps)
          setCurrentStatus(req.status || 'pending')
          findNextApproverRestock(req, steps)
        }
      }
    } catch (err) {
      console.error('[v0] Error fetching workflow status:', err)
    } finally {
      setLoading(false)
    }
  }

  const buildChemicalRequisitionWorkflow = (req: any): WorkflowStep[] => {
    const steps: WorkflowStep[] = []

    // HOD Approval
    if (req.location_type === 'Head Office' || req.location_type === 'Regional') {
      steps.push({
        role: 'hod',
        displayName: 'Head of Department (HOD)',
        status: req.hod_approval ? 'approved' : req.hod_approval === false ? 'rejected' : 'pending',
        approvedAt: req.hod_approved_at,
        notes: req.hod_remarks,
      })
    }

    // District Officer Approval (for non-HO)
    if (req.location_type === 'District') {
      steps.push({
        role: 'district_officer',
        displayName: 'District Officer',
        status: req.district_officer_approval ? 'approved' : req.district_officer_approval === false ? 'rejected' : 'pending',
        approvedAt: req.district_officer_approved_at,
        notes: req.district_officer_remarks,
      })
    }

    // Zonal Officer Approval
    if (req.location_type === 'District' || req.location_type === 'Zonal') {
      steps.push({
        role: 'zonal_officer',
        displayName: 'Zonal Officer',
        status: req.zonal_officer_approval ? 'approved' : req.zonal_officer_approval === false ? 'rejected' : 'pending',
        approvedAt: req.zonal_officer_approved_at,
        notes: req.zonal_officer_remarks,
      })
    }

    // Regional Store Keeper Approval
    steps.push({
      role: 'regional_sk',
      displayName: 'Regional Store Keeper',
      status: req.regional_store_keeper_approval ? 'approved' : req.regional_store_keeper_approval === false ? 'rejected' : 'pending',
      approvedAt: req.regional_store_keeper_approved_at,
      notes: req.regional_store_keeper_remarks,
    })

    // Account Head Approval
    steps.push({
      role: 'account_head',
      displayName: 'Account Head',
      status: req.account_head_approval ? 'approved' : req.account_head_approval === false ? 'rejected' : 'pending',
      approvedAt: req.account_head_approved_at,
      notes: req.account_head_remarks,
    })

    // Executive Approval
    steps.push({
      role: 'executive',
      displayName: 'Head Office Executive',
      status: req.executive_approval ? 'approved' : req.executive_approval === false ? 'rejected' : 'pending',
      approvedAt: req.executive_approved_at,
      notes: req.executive_remarks,
    })

    return steps
  }

  const buildRestockRequestWorkflow = (req: any): WorkflowStep[] => {
    const steps: WorkflowStep[] = []

    // Regional Manager/Officer approval
    steps.push({
      role: 'regional_manager',
      displayName: 'Regional Manager/Officer',
      status: req.regional_status ? (req.regional_status === 'approved' ? 'approved' : 'pending') : 'pending',
      approvedAt: req.regional_approved_at,
      notes: req.regional_notes,
    })

    // Zonal Officer approval
    steps.push({
      role: 'zonal_officer',
      displayName: 'Zonal Officer',
      status: req.zonal_status ? (req.zonal_status === 'approved' ? 'approved' : 'pending') : 'pending',
      approvedAt: req.zonal_approved_at,
      notes: req.zonal_notes,
    })

    // Head Office approval
    steps.push({
      role: 'ho_executive',
      displayName: 'Head Office Executive',
      status: req.ho_status ? (req.ho_status === 'approved' ? 'approved' : 'pending') : 'pending',
      approvedAt: req.completed_at,
      notes: req.ho_notes,
    })

    // Source assignment
    if (req.status === 'source_assigned') {
      steps.push({
        role: 'source',
        displayName: 'Source Location Assignment',
        status: req.source_location_id ? 'approved' : 'pending',
        approvedAt: req.source_assigned_at,
        notes: `Source: Location ID ${req.source_location_id}`,
      })
    }

    return steps
  }

  const findNextApprover = (req: any, steps: WorkflowStep[]) => {
    const status = String(req.status || '').toLowerCase()
    const nextStep = steps.find(s => s.status === 'pending')

    if (nextStep) {
      setNextApprover(nextStep.displayName)
    } else if (status === 'inactive') {
      setNextApprover('Request Complete')
    } else if (status === 'issued') {
      setNextApprover('Awaiting Staff Confirmation')
    } else if (status === 'approved') {
      setNextApprover('Request Complete - Ready for Issuance')
    } else if (status === 'rejected') {
      setNextApprover('Request Rejected')
    } else {
      setNextApprover('Workflow in progress')
    }
  }

  const findNextApproverRestock = (req: any, steps: WorkflowStep[]) => {
    const nextStep = steps.find(s => s.status === 'pending')
    if (nextStep) {
      setNextApprover(nextStep.displayName)
    } else if (req.status === 'completed') {
      setNextApprover('Request Complete')
    }
  }

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading workflow status...</div>
  }

  if (workflowSteps.length === 0) {
    return <div className="text-sm text-muted-foreground">No workflow data available</div>
  }

  const isCompleteStatus = ['approved', 'issued', 'inactive'].includes(currentStatus)

  const statusColor =
    isCompleteStatus
      ? 'bg-green-100 text-green-800'
      : currentStatus === 'rejected'
        ? 'bg-red-100 text-red-800'
        : 'bg-yellow-100 text-yellow-800'

  const statusIcon =
    isCompleteStatus ? (
      <CheckCircle2 className="h-4 w-4" />
    ) : currentStatus === 'rejected' ? (
      <AlertCircle className="h-4 w-4" />
    ) : (
      <Clock className="h-4 w-4" />
    )

  const approvedCount = workflowSteps.filter(s => s.status === 'approved').length
  const totalCount = workflowSteps.length

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-lg">Approval Workflow Status</CardTitle>
        <CardDescription>Track your request through the approval process</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Current Status Summary */}
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 ${statusColor}`}>
              {statusIcon}
              {currentStatus.toUpperCase()}
            </span>
          </div>
          <div className="text-sm text-muted-foreground">
            {approvedCount} of {totalCount} approvals
          </div>
        </div>

        {/* Next Action Alert */}
        {currentStatus === 'pending' && (
          <Alert className="border-blue-200 bg-blue-50">
            <User className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-blue-900">
              <strong>Next Step:</strong> Waiting for approval from{' '}
              <span className="font-semibold">{nextApprover}</span>
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === 'rejected' && (
          <Alert className="border-red-200 bg-red-50">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-red-900">
              <strong>Request Rejected</strong> - Please contact your manager for details
            </AlertDescription>
          </Alert>
        )}

        {currentStatus === 'approved' && (
          <Alert className="border-green-200 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-900">
              <strong>Approved!</strong> Your request is ready for {nextApprover}
            </AlertDescription>
          </Alert>
        )}

        {/* Workflow Timeline */}
        <div className="space-y-3 mt-6">
          <h4 className="text-sm font-semibold text-muted-foreground">Approval Timeline</h4>
          <div className="space-y-2">
            {workflowSteps.map((step, idx) => (
              <div key={step.role} className="flex gap-3">
                {/* Timeline Line */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 ${
                      step.status === 'approved'
                        ? 'bg-green-100 text-green-700'
                        : step.status === 'rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {step.status === 'approved' ? '✓' : step.status === 'rejected' ? '✗' : '◯'}
                  </div>
                  {idx < workflowSteps.length - 1 && (
                    <div className="w-0.5 h-12 bg-gray-200 mt-2" />
                  )}
                </div>

                {/* Step Content */}
                <div className="flex-1 pt-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm">{step.displayName}</p>
                    <Badge
                      variant="outline"
                      className={
                        step.status === 'approved'
                          ? 'bg-green-50 text-green-700 border-green-200'
                          : step.status === 'rejected'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                      }
                    >
                      {step.status === 'approved' ? 'Approved' : step.status === 'rejected' ? 'Rejected' : 'Pending'}
                    </Badge>
                  </div>

                  {step.approvedAt && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(step.approvedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  )}

                  {step.notes && (
                    <p className="text-xs text-muted-foreground mt-1 italic">"{step.notes}"</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-6 pt-4 border-t">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-muted-foreground">Overall Progress</span>
            <span className="text-xs text-muted-foreground">
              {approvedCount}/{totalCount}
            </span>
          </div>
          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all"
              style={{ width: `${(approvedCount / totalCount) * 100}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
