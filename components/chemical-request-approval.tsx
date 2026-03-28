'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { usePermissions } from '@/lib/permissions'
import { AlertCircle, CheckCircle, Clock, XCircle, Plus } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface ChemicalRequest {
  id: number
  requester_id: number
  requester_role: string
  chemical_id: number
  quantity: number
  status: 'pending_rm' | 'pending_ho' | 'approved' | 'rejected'
  request_type: 'district' | 'regional'
  notes: string
  created_at: string
  chemical_name?: string
  requester_name?: string
}

interface ApprovalLog {
  id: number
  request_id: number
  approved_by: number
  approver_role: string
  decision: 'approved' | 'rejected' | 'pending'
  comments: string
  timestamp: string
}

export function ChemicalRequestApproval() {
  const [requests, setRequests] = useState<ChemicalRequest[]>([])
  const [selectedRequest, setSelectedRequest] = useState<ChemicalRequest | null>(null)
  const [approvalLogs, setApprovalLogs] = useState<ApprovalLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [approvingId, setApprovingId] = useState<number | null>(null)
  const [approvalNotes, setApprovalNotes] = useState('')
  const [selectedAction, setSelectedAction] = useState<'approved' | 'rejected' | ''>('')
  const { canApproveDigitalForms } = usePermissions()
  const supabase = createClient()

  useEffect(() => {
    fetchRequests()
  }, [])

  const fetchRequests = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemical_requests')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      setRequests(data || [])
    } catch (error) {
      console.error('[v0] Error fetching requests:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchApprovalLogs = async (requestId: number) => {
    try {
      const { data, error } = await supabase
        .from('approval_logs')
        .select('*')
        .eq('request_id', requestId)
        .order('timestamp', { ascending: false })

      if (error) throw error
      setApprovalLogs(data || [])
    } catch (error) {
      console.error('[v0] Error fetching approval logs:', error)
    }
  }

  const handleSelectRequest = (request: ChemicalRequest) => {
    setSelectedRequest(request)
    fetchApprovalLogs(request.id)
    setSelectedAction('')
    setApprovalNotes('')
  }

  const handleApproveRequest = async () => {
    if (!selectedRequest || !selectedAction) return

    try {
      setApprovingId(selectedRequest.id)

      // Update request status
      const newStatus =
        selectedAction === 'approved'
          ? selectedRequest.status === 'pending_rm'
            ? 'pending_ho'
            : 'approved'
          : 'rejected'

      const { error: updateError } = await supabase
        .from('chemical_requests')
        .update({ status: newStatus })
        .eq('id', selectedRequest.id)

      if (updateError) throw updateError

      // Create approval log
      const { error: logError } = await supabase.from('approval_logs').insert({
        request_id: selectedRequest.id,
        approved_by: 1, // This would be replaced with actual user ID
        approver_role: 'Admin', // This would be replaced with actual role
        decision: selectedAction,
        comments: approvalNotes,
      })

      if (logError) throw logError

      // Refresh data
      await fetchRequests()
      const updatedRequest = { ...selectedRequest, status: newStatus }
      setSelectedRequest(updatedRequest)
      await fetchApprovalLogs(selectedRequest.id)

      setSelectedAction('')
      setApprovalNotes('')
    } catch (error) {
      console.error('[v0] Error approving request:', error)
    } finally {
      setApprovingId(null)
    }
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

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Requests List */}
        <Card>
          <CardHeader>
            <CardTitle>Chemical Requests</CardTitle>
            <CardDescription>Pending approval requests</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center text-gray-500">Loading requests...</p>
            ) : requests.length === 0 ? (
              <p className="text-center text-gray-500">No requests found</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {requests.map((request) => (
                  <div
                    key={request.id}
                    onClick={() => handleSelectRequest(request)}
                    className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedRequest?.id === request.id
                        ? 'bg-blue-50 border-blue-300'
                        : 'hover:bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(request.status)}
                          <span className="font-medium">{request.chemical_id}</span>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">
                          Qty: {request.quantity}
                        </p>
                        <p className="text-xs text-gray-500">
                          {new Date(request.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Badge variant={request.status === 'approved' ? 'default' : 'secondary'}>
                        {getStatusLabel(request.status)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Request Details & Approval */}
        <Card>
          <CardHeader>
            <CardTitle>Request Details</CardTitle>
            <CardDescription>Review and approve</CardDescription>
          </CardHeader>
          <CardContent>
            {selectedRequest ? (
              <div className="space-y-4">
                <div className="space-y-3 bg-gray-50 p-3 rounded">
                  <div>
                    <label className="text-sm text-gray-600">Chemical ID</label>
                    <p className="font-medium">{selectedRequest.chemical_id}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Requester Role</label>
                    <p className="font-medium">{selectedRequest.requester_role}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Quantity</label>
                    <p className="font-medium">{selectedRequest.quantity}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Request Type</label>
                    <p className="font-medium capitalize">{selectedRequest.request_type}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Status</label>
                    <div className="flex items-center gap-2 mt-1">
                      {getStatusIcon(selectedRequest.status)}
                      <span className="font-medium">{getStatusLabel(selectedRequest.status)}</span>
                    </div>
                  </div>
                  {selectedRequest.notes && (
                    <div>
                      <label className="text-sm text-gray-600">Notes</label>
                      <p className="text-sm mt-1">{selectedRequest.notes}</p>
                    </div>
                  )}
                </div>

                {canApproveDigitalForms() && selectedRequest.status !== 'approved' && selectedRequest.status !== 'rejected' && (
                  <div className="space-y-3 border-t pt-4">
                    <Select value={selectedAction} onValueChange={(value: any) => setSelectedAction(value)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select action" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="approved">Approve</SelectItem>
                        <SelectItem value="rejected">Reject</SelectItem>
                      </SelectContent>
                    </Select>

                    <Textarea
                      placeholder="Add approval notes..."
                      value={approvalNotes}
                      onChange={(e) => setApprovalNotes(e.target.value)}
                      className="min-h-20"
                    />

                    <Button
                      onClick={handleApproveRequest}
                      disabled={!selectedAction || approvingId === selectedRequest.id}
                      className="w-full"
                      variant={selectedAction === 'approved' ? 'default' : 'destructive'}
                    >
                      {approvingId === selectedRequest.id ? 'Processing...' : 'Submit Decision'}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-center text-gray-500">Select a request to view details</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Approval History */}
      {selectedRequest && approvalLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Approval History</CardTitle>
            <CardDescription>Approval timeline for this request</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {approvalLogs.map((log) => (
                <div key={log.id} className="border-l-4 border-blue-300 pl-4 py-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium capitalize">{log.decision}</p>
                      <p className="text-sm text-gray-600">{log.approver_role}</p>
                    </div>
                    <span className="text-xs text-gray-500">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  {log.comments && (
                    <p className="text-sm text-gray-600 mt-2">{log.comments}</p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
