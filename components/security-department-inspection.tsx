'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertCircle } from 'lucide-react'

export function SecurityDepartmentInspection() {
  const supabase = createClient()
  const [inspections, setInspections] = useState<any[]>([])
  const [selectedInspection, setSelectedInspection] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isApproving, setIsApproving] = useState(false)
  const [notes, setNotes] = useState('')
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [previousApprovals, setPreviousApprovals] = useState<any[]>([])

  useEffect(() => {
    fetchInspections()
  }, [])

  const fetchInspections = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemical_receipt_inspections')
        .select('*')
        .eq('status', 'awaiting_inspection')
        .order('created_at', { ascending: false })

      if (error) throw error
      setInspections(data || [])
    } catch (error) {
      console.error('Error fetching inspections:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchApprovalHistory = async (inspectionId: number) => {
    try {
      const { data, error } = await supabase
        .from('inspection_approvals_new')
        .select('*')
        .eq('inspection_id', inspectionId)
        .order('created_at', { ascending: false })

      if (error) throw error
      setPreviousApprovals(data || [])
    } catch (error) {
      console.error('Error fetching history:', error)
    }
  }

  const handleSelectInspection = (inspection: any) => {
    setSelectedInspection(inspection)
    fetchApprovalHistory(inspection.id)
  }

  const handleApprove = async (approved: boolean) => {
    if (!selectedInspection) return

    try {
      setIsApproving(true)

      // Check if both User and Audit departments approved
      const userDeptApproval = previousApprovals.find(
        (a) => a.department === 'User Department' && a.approval_status === 'approved'
      )
      const auditDeptApproval = previousApprovals.find(
        (a) => a.department === 'Audit Department' && a.approval_status === 'approved'
      )

      if (!userDeptApproval || !auditDeptApproval) {
        setNotification({
          type: 'error',
          message: 'Cannot approve - User and Audit Departments must approve first',
        })
        setIsApproving(false)
        return
      }

      // Record approval
      const { error: approvalError } = await supabase
        .from('inspection_approvals_new')
        .insert({
          inspection_id: selectedInspection.id,
          department: 'Security Department',
          approval_status: approved ? 'approved' : 'rejected',
          approval_comments: notes,
          approval_date: new Date().toISOString(),
          approver_role: 'Security Department',
        })

      if (approvalError) throw approvalError

      if (!approved) {
        await supabase
          .from('chemical_receipt_inspections')
          .update({ status: 'rejected', all_approvals_complete: true })
          .eq('id', selectedInspection.id)

        setNotification({
          type: 'error',
          message: 'Receipt rejected by Security Department',
        })
      } else {
        setNotification({
          type: 'success',
          message: 'Receipt approved by Security Department',
        })
      }

      setNotes('')
      setSelectedInspection(null)
      fetchInspections()
    } catch (error) {
      console.error('Error approving:', error)
      setNotification({ type: 'error', message: 'Failed to process approval' })
    } finally {
      setIsApproving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Security Department</CardTitle>
            <CardDescription>Third stage - Verify packaging and safety compliance</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center text-gray-500">Loading...</p>
            ) : inspections.length === 0 ? (
              <p className="text-center text-gray-500">No receipts awaiting security approval</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {inspections.map((inspection) => (
                  <div
                    key={inspection.id}
                    onClick={() => handleSelectInspection(inspection)}
                    className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedInspection?.id === inspection.id
                        ? 'bg-blue-50 border-blue-300'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <p className="font-medium">{inspection.supplier_name}</p>
                    <p className="text-sm text-gray-600">{inspection.delivery_date}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Security Review</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedInspection ? (
              <div className="space-y-4">
                <div className="bg-gray-50 p-3 rounded space-y-2">
                  <div>
                    <p className="text-sm text-gray-600">Supplier</p>
                    <p className="font-medium">{selectedInspection.supplier_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Delivery Date</p>
                    <p className="font-medium">{selectedInspection.delivery_date}</p>
                  </div>
                </div>

                {previousApprovals.length > 0 && (
                  <div className="border-t pt-3">
                    <p className="text-sm font-medium mb-2">Approval History</p>
                    {previousApprovals.map((approval) => (
                      <div key={approval.id} className="text-xs p-2 bg-gray-100 rounded mb-1">
                        <p className="font-medium">{approval.department}</p>
                        <Badge variant={approval.approval_status === 'approved' ? 'default' : 'destructive'}>
                          {approval.approval_status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                {notification && (
                  <Alert variant={notification.type === 'success' ? 'default' : 'destructive'}>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{notification.message}</AlertDescription>
                  </Alert>
                )}

                <div>
                  <label className="text-sm font-medium">Security Assessment Notes</label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Document security and safety findings..."
                    className="mt-1 min-h-20"
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => handleApprove(true)}
                    disabled={isApproving}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {isApproving ? 'Processing...' : 'Approve'}
                  </Button>
                  <Button
                    onClick={() => handleApprove(false)}
                    disabled={isApproving}
                    variant="destructive"
                    className="flex-1"
                  >
                    {isApproving ? 'Processing...' : 'Reject'}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-center text-gray-500">Select a receipt to review</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
