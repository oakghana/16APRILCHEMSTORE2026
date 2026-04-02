'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { usePermissions } from '@/lib/permissions'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react'
import { StockLevelInfoPanel } from '@/components/stock-level-info-panel'

interface Request {
  id: number
  request_type: string
  requester_id: number
  requester_role: string
  status: string
  description: string
  notes: string
  rm_approval_notes?: string
  ho_approval_notes?: string
  created_at: string
  updated_at: string
}

export function RequestApprovalWorkflow() {
  const { user } = useAuth()
  const permissions = usePermissions()
  const supabase = createClient()

  const [requests, setRequests] = useState<Request[]>([])
  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [approvalNotes, setApprovalNotes] = useState('')
  const [notification, setNotification] = useState<{type: 'success' | 'error'; message: string} | null>(null)

  useEffect(() => {
    if (user) {
      fetchRequests()
    }
  }, [user])

  const fetchRequests = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('request_and_approval_workflow')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      setRequests(data || [])
    } catch (error) {
      console.error('Error fetching requests:', error)
      setNotification({ type: 'error', message: 'Failed to load requests' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleApprove = async (request: Request, decision: 'approved' | 'rejected') => {
    if (!user || !selectedRequest) return

    try {
      setIsSubmitting(true)

      let newStatus = 'approved'
      if (decision === 'rejected') {
        newStatus = 'rejected'
      } else if (permissions.canApproveDistrictRequest()) {
        // Regional Manager approving District request → pending_ho
        newStatus = 'pending_ho'
      } else if (permissions.canApproveRequestAsHOExecutive()) {
        // HO Executive final approval
        newStatus = 'ready_for_processing'
      }

      // Update request
      const updateData: any = {
        status: newStatus,
        updated_at: new Date().toISOString(),
      }

      if (permissions.canApproveDistrictRequest()) {
        updateData.rm_approval_notes = approvalNotes
      } else if (permissions.canApproveRequestAsHOExecutive()) {
        updateData.ho_approval_notes = approvalNotes
      }

      const { error: updateError } = await supabase
        .from('request_and_approval_workflow')
        .update(updateData)
        .eq('id', request.id)

      if (updateError) throw updateError

      setNotification({ type: 'success', message: `Request ${decision} successfully` })
      setApprovalNotes('')
      setSelectedRequest(null)
      await fetchRequests()
    } catch (error) {
      console.error('Error processing approval:', error)
      setNotification({ type: 'error', message: 'Failed to process approval' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const getPendingRequests = () => {
    if (permissions.canApproveDistrictRequest()) {
      return requests.filter((r) => r.status === 'pending_rm')
    } else if (permissions.canApproveRequestAsHOExecutive()) {
      return requests.filter((r) => r.status === 'pending_ho')
    } else if (permissions.canProcessAsStorekeep()) {
      return requests.filter((r) => r.status === 'ready_for_processing')
    }
    return []
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
      case 'ready_for_processing':
        return <CheckCircle className="h-5 w-5 text-green-500" />
      case 'rejected':
        return <XCircle className="h-5 w-5 text-red-500" />
      case 'pending_rm':
      case 'pending_ho':
        return <Clock className="h-5 w-5 text-yellow-500" />
      default:
        return <AlertCircle className="h-5 w-5 text-gray-500" />
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending_rm':
        return 'Pending Regional Manager'
      case 'pending_ho':
        return 'Pending Head Office Executive'
      case 'ready_for_processing':
        return 'Ready for Processing'
      case 'approved':
        return 'Approved'
      case 'rejected':
        return 'Rejected'
      default:
        return status
    }
  }

  const canApprove =
    permissions.canApproveDistrictRequest() ||
    permissions.canApproveRequestAsHOExecutive() ||
    permissions.canProcessAsStorekeep()

  if (!canApprove) {
    return (
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>You do not have permission to process requests.</AlertDescription>
      </Alert>
    )
  }

  const pendingRequests = getPendingRequests()

  return (
    <div className="space-y-6">
      {notification && (
        <Alert variant={notification.type === 'success' ? 'default' : 'destructive'}>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{notification.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Requests List */}
        <Card>
          <CardHeader>
            <CardTitle>Pending Requests</CardTitle>
            <CardDescription>Click to review</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center text-gray-500">Loading...</p>
            ) : pendingRequests.length === 0 ? (
              <p className="text-center text-gray-500">No pending requests</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {pendingRequests.map((request) => (
                  <div
                    key={request.id}
                    onClick={() => setSelectedRequest(request)}
                    className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedRequest?.id === request.id
                        ? 'bg-blue-50 border-blue-300'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1">
                        {getStatusIcon(request.status)}
                        <div>
                          <p className="font-medium text-sm">{request.request_type}</p>
                          <p className="text-xs text-gray-600">{request.requester_role}</p>
                        </div>
                      </div>
                      <Badge variant="outline">{getStatusLabel(request.status)}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Approval Panel */}
        <Card>
          <CardHeader>
            <CardTitle>Review & Approve</CardTitle>
            <CardDescription>
              {selectedRequest ? `${selectedRequest.request_type}` : 'Select a request'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedRequest ? (
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-lg space-y-3">
                  <div>
                    <p className="text-xs text-gray-600">Type</p>
                    <p className="font-medium">{selectedRequest.request_type}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Requester</p>
                    <p className="font-medium">{selectedRequest.requester_role}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Description</p>
                    <p className="text-sm">{selectedRequest.description}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Status</p>
                    <div className="flex items-center gap-1 mt-1">
                      {getStatusIcon(selectedRequest.status)}
                      <span className="text-sm font-medium">{getStatusLabel(selectedRequest.status)}</span>
                    </div>
                  </div>
                </div>

                {/* Stock Level Information for Decision Making */}
                <div className="border-t pt-4 mb-4">
                  <p className="text-xs font-semibold text-gray-600 mb-3 uppercase tracking-wide">Current Stock & Availability</p>
                  <StockLevelInfoPanel
                    showAggregated={true}
                    compact={true}
                  />
                </div>

                <div className="space-y-3 border-t pt-4">
                  <div>
                    <label className="text-sm font-medium">Approval Notes</label>
                    <Textarea
                      value={approvalNotes}
                      onChange={(e) => setApprovalNotes(e.target.value)}
                      placeholder="Add notes..."
                      className="mt-1 min-h-20"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleApprove(selectedRequest, 'approved')}
                      disabled={isSubmitting}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      {isSubmitting ? 'Processing...' : 'Approve'}
                    </Button>
                    <Button
                      onClick={() => handleApprove(selectedRequest, 'rejected')}
                      disabled={isSubmitting}
                      variant="destructive"
                      className="flex-1"
                    >
                      {isSubmitting ? 'Processing...' : 'Reject'}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-center text-gray-500">Select a request to review</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
