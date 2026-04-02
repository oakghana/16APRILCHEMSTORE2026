'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { usePermissions } from '@/lib/permissions'
import { AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StockLevelInfoPanel } from '@/components/stock-level-info-panel'

interface ChemicalRequest {
  id: string
  requester_id: number
  chemical_name: string
  quantity: number
  unit: string
  reason: string
  status: 'pending_rm' | 'pending_ho' | 'approved' | 'rejected'
  rm_notes?: string
  ho_notes?: string
  requested_at: string
  updated_at: string
}

interface ApprovalLog {
  id: string
  request_id: string
  approved_by: number
  status: string
  notes: string
  approver_role: string
  timestamp: string
}

export function ChemicalRequestApproval() {
  const { user } = useAuth()
  const permissions = usePermissions()
  const supabase = createClient()

  const [requests, setRequests] = useState<ChemicalRequest[]>([])
  const [selectedRequest, setSelectedRequest] = useState<ChemicalRequest | null>(null)
  const [approvalLogs, setApprovalLogs] = useState<ApprovalLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [approvalNotes, setApprovalNotes] = useState('')
  const [notification, setNotification] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  useEffect(() => {
    if (user) {
      fetchRequests()
    }
  }, [user])

  const fetchRequests = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemical_requests')
        .select('*')
        .order('requested_at', { ascending: false })

      if (error) throw error
      setRequests(data || [])
    } catch (error) {
      console.error('Error fetching requests:', error)
      setNotification({
        type: 'error',
        message: 'Failed to load requests',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const fetchApprovalLogs = async (requestId: string) => {
    try {
      const { data, error } = await supabase
        .from('approval_logs')
        .select('*')
        .eq('request_id', requestId)
        .order('timestamp', { ascending: false })

      if (error) throw error
      setApprovalLogs(data || [])
    } catch (error) {
      console.error('Error fetching approval logs:', error)
    }
  }

  const handleSelectRequest = (request: ChemicalRequest) => {
    setSelectedRequest(request)
    fetchApprovalLogs(request.id)
    setApprovalNotes('')
  }

  const sendNotificationToRequester = async (
    request: ChemicalRequest,
    decision: 'approved' | 'rejected'
  ) => {
    try {
      const approverRole = permissions.canApproveRegionalRequests()
        ? 'Head Office Executive'
        : 'Regional Manager'

      const message =
        decision === 'approved'
          ? `Your chemical request for ${request.chemical_name} (${request.quantity} ${request.unit}) has been approved by ${approverRole}.`
          : `Your chemical request for ${request.chemical_name} (${request.quantity} ${request.unit}) has been rejected by ${approverRole}. Reason: ${approvalNotes}`

      await supabase.from('notifications').insert({
        user_id: request.requester_id,
        title: `Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        message,
        type: decision === 'approved' ? 'success' : 'error',
        request_id: request.id,
        read: false,
        created_at: new Date().toISOString(),
      })
    } catch (error) {
      console.error('Error sending notification:', error)
    }
  }

  const handleApproveRequest = async (decision: 'approved' | 'rejected') => {
    if (!selectedRequest || !user) return

    try {
      setIsSubmitting(true)

      // Determine next status based on current status and user role
      let nextStatus: 'pending_ho' | 'approved' | 'rejected' = 'pending_ho'

      if (decision === 'rejected') {
        nextStatus = 'rejected'
      } else if (permissions.canApproveRegionalRequests()) {
        // Head Office Executive - final approval
        nextStatus = 'approved'
      } else if (permissions.canApproveDistrictRequests()) {
        // Regional Manager - send to Head Office
        nextStatus = 'pending_ho'
      }

      // Update request status
      const updateData: any = {
        status: nextStatus,
        updated_at: new Date().toISOString(),
      }

      if (permissions.canApproveRegionalRequests()) {
        updateData.ho_notes = approvalNotes
      } else {
        updateData.rm_notes = approvalNotes
      }

      const { error: updateError } = await supabase
        .from('chemical_requests')
        .update(updateData)
        .eq('id', selectedRequest.id)

      if (updateError) throw updateError

      // Create approval log
      const { error: logError } = await supabase.from('approval_logs').insert({
        request_id: selectedRequest.id,
        approved_by: user.id,
        status: decision,
        notes: approvalNotes,
        approver_role: user.user_roles?.name,
        timestamp: new Date().toISOString(),
      })

      if (logError) throw logError

      // Send notification to requester
      await sendNotificationToRequester(selectedRequest, decision)

      setNotification({
        type: 'success',
        message: `Request ${decision === 'approved' ? 'approved' : 'rejected'} successfully`,
      })

      // Refresh data
      await fetchRequests()
      setSelectedRequest(null)
      setApprovalNotes('')
    } catch (error) {
      console.error('Error processing approval:', error)
      setNotification({
        type: 'error',
        message: 'Failed to process approval',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const getPendingRequests = () => {
    if (permissions.canApproveRegionalRequests()) {
      // Head Office Executive sees pending_ho
      return requests.filter((r) => r.status === 'pending_ho')
    } else if (permissions.canApproveDistrictRequests()) {
      // Regional Manager sees pending_rm
      return requests.filter((r) => r.status === 'pending_rm')
    }
    return []
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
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
        return 'Pending Head Office'
      case 'approved':
        return 'Approved'
      case 'rejected':
        return 'Rejected'
      default:
        return status
    }
  }

  const canApprove =
    permissions.canApproveRegionalRequests() ||
    permissions.canApproveDistrictRequests()

  if (!canApprove) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          You do not have permission to approve chemical requests.
        </AlertDescription>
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

      <Tabs defaultValue="pending" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="pending">
            Pending ({pendingRequests.length})
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {isLoading ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-center text-gray-500">Loading requests...</p>
              </CardContent>
            </Card>
          ) : pendingRequests.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-center text-gray-500">No pending approvals</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Requests List */}
              <Card>
                <CardHeader>
                  <CardTitle>Pending Requests</CardTitle>
                  <CardDescription>Click to review</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {pendingRequests.map((request) => (
                      <div
                        key={request.id}
                        onClick={() => handleSelectRequest(request)}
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
                              <p className="font-medium text-sm">
                                {request.chemical_name}
                              </p>
                              <p className="text-xs text-gray-600">
                                {request.quantity} {request.unit}
                              </p>
                            </div>
                          </div>
                          <Badge variant="outline">
                            {new Date(request.requested_at).toLocaleDateString()}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Request Details & Approval */}
              <Card>
                <CardHeader>
                  <CardTitle>Review & Approve</CardTitle>
                  <CardDescription>
                    {selectedRequest
                      ? `${selectedRequest.chemical_name}`
                      : 'Select a request'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {selectedRequest ? (
                    <div className="space-y-4">
                      <div className="bg-gray-50 p-4 rounded-lg space-y-3">
                        <div>
                          <p className="text-xs text-gray-600">Chemical Name</p>
                          <p className="font-medium">
                            {selectedRequest.chemical_name}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-xs text-gray-600">Quantity</p>
                            <p className="font-medium">
                              {selectedRequest.quantity} {selectedRequest.unit}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-600">Status</p>
                            <div className="flex items-center gap-1 mt-1">
                              {getStatusIcon(selectedRequest.status)}
                              <span className="text-sm font-medium">
                                {getStatusLabel(selectedRequest.status)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Reason</p>
                          <p className="text-sm">{selectedRequest.reason}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Requested</p>
                          <p className="text-sm">
                            {new Date(selectedRequest.requested_at).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {/* Stock Level Information for Decision Making */}
                      <div className="border-t pt-4">
                        <p className="text-xs font-semibold text-gray-600 mb-3 uppercase tracking-wide">Current Stock & Availability</p>
                        <StockLevelInfoPanel
                          chemicalIds={[selectedRequest.chemical_id || parseInt(selectedRequest.id)]}
                          showAggregated={true}
                          compact={true}
                        />
                      </div>

                      <div className="space-y-3 border-t pt-4">
                        <div>
                          <label className="text-sm font-medium">
                            Approval Notes
                          </label>
                          <Textarea
                            value={approvalNotes}
                            onChange={(e) => setApprovalNotes(e.target.value)}
                            placeholder="Add your notes here..."
                            className="mt-1 min-h-20"
                          />
                        </div>

                        <div className="flex gap-2">
                          <Button
                            onClick={() => handleApproveRequest('approved')}
                            disabled={isSubmitting}
                            className="flex-1 bg-green-600 hover:bg-green-700"
                          >
                            {isSubmitting ? 'Processing...' : 'Approve'}
                          </Button>
                          <Button
                            onClick={() => handleApproveRequest('rejected')}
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
                    <p className="text-center text-gray-500">
                      Select a request to review
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          {selectedRequest && approvalLogs.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Approval History</CardTitle>
                <CardDescription>
                  {selectedRequest.chemical_name}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {approvalLogs.map((log) => (
                    <div
                      key={log.id}
                      className="border-l-4 border-blue-300 pl-4 py-2"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-medium capitalize">
                            {log.status}
                          </p>
                          <p className="text-sm text-gray-600">
                            {log.approver_role}
                          </p>
                        </div>
                        <span className="text-xs text-gray-500">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {log.notes && (
                        <p className="text-sm text-gray-600 mt-2">{log.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="pt-6">
                <p className="text-center text-gray-500">
                  {selectedRequest
                    ? 'No approval history'
                    : 'Select a request to view history'}
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
