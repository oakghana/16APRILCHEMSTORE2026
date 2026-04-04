'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CheckCircle2, Clock, AlertCircle, ArrowRight, User, Calendar } from 'lucide-react'

interface WorkflowStep {
  role: string
  status: 'pending' | 'approved' | 'rejected'
  approvedBy?: string
  approvedAt?: string
  notes?: string
  sequence: number
}

interface RestockRequestWorkflow {
  id: number
  status: string
  requesting_officer_role: string
  requesting_officer_name: string
  regional_manager_name?: string
  regional_status?: string
  ho_executive_name?: string
  ho_status?: string
  regional_approved_at?: string
  regional_notes?: string
  ho_notes?: string
  rejection_reason?: string
}

export function RestockRequestWorkflowTimeline({ request }: { request: RestockRequestWorkflow }) {
  const [steps, setSteps] = useState<WorkflowStep[]>([])

  useEffect(() => {
    if (request) {
      const workflowSteps: WorkflowStep[] = [
        {
          role: request.requesting_officer_role || 'Requester',
          status: 'approved',
          approvedBy: request.requesting_officer_name,
          approvedAt: request.created_at,
          sequence: 1,
        },
        {
          role: 'Regional Manager',
          status: request.regional_status === 'approved' ? 'approved' : 'pending',
          approvedBy: request.regional_manager_name,
          approvedAt: request.regional_approved_at,
          notes: request.regional_notes,
          sequence: 2,
        },
        {
          role: 'HO Executive',
          status: request.ho_status === 'approved' ? 'approved' : request.regional_status === 'approved' ? 'pending' : 'pending',
          approvedBy: request.ho_executive_name,
          approvedAt: request.ho_status === 'approved' ? request.updated_at : undefined,
          notes: request.ho_notes,
          sequence: 3,
        },
      ]

      setSteps(workflowSteps)
    }
  }, [request])

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle2 className="h-5 w-5 text-green-600" />
      case 'rejected':
        return <AlertCircle className="h-5 w-5 text-red-600" />
      default:
        return <Clock className="h-5 w-5 text-amber-600" />
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-100 text-green-800">Approved</Badge>
      case 'rejected':
        return <Badge className="bg-red-100 text-red-800">Rejected</Badge>
      default:
        return <Badge className="bg-amber-100 text-amber-800">Pending</Badge>
    }
  }

  const nextApprover = steps.find(s => s.status === 'pending')

  return (
    <div className="space-y-4">
      {nextApprover && (
        <Alert className="border-blue-200 bg-blue-50">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <AlertDescription className="text-blue-900">
            <span className="font-semibold">Next Step:</span> Awaiting approval from{' '}
            <span className="font-bold">{nextApprover.role}</span>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Approval Workflow</CardTitle>
          <CardDescription>Track request through approval chain</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {steps.map((step, index) => (
              <div key={step.sequence}>
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100">
                      {getStatusIcon(step.status)}
                    </div>
                    {index < steps.length - 1 && (
                      <div className="mt-2 h-12 w-1 bg-gray-200" />
                    )}
                  </div>

                  <div className="flex-1 pt-1">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium text-gray-900">{step.role}</h4>
                        {step.approvedBy && (
                          <p className="text-sm text-gray-600">Approved by: {step.approvedBy}</p>
                        )}
                      </div>
                      {getStatusBadge(step.status)}
                    </div>

                    {step.approvedAt && (
                      <div className="mt-2 flex items-center gap-1 text-xs text-gray-500">
                        <Calendar className="h-3 w-3" />
                        {new Date(step.approvedAt).toLocaleDateString()} at{' '}
                        {new Date(step.approvedAt).toLocaleTimeString()}
                      </div>
                    )}

                    {step.notes && (
                      <p className="mt-2 text-sm text-gray-700">
                        <span className="font-medium">Notes:</span> {step.notes}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {request.status === 'rejected' && request.rejection_reason && (
        <Alert className="border-red-200 bg-red-50">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-900">
            <span className="font-semibold">Rejection Reason:</span> {request.rejection_reason}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
