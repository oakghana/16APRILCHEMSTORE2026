'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, CheckCircle2, XCircle, Clock } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from './data-table'

interface Requisition {
  id: string
  requisition_number: string
  purpose: string
  created_at: string
  status: string
  requester_name: string
  requester_rank: string
  department: string
  requisition_items: Array<{
    id: string
    chemical_id: string
    quantity_figures: number
    unit_type: string
    chemicals: { id: string; name: string; measurement_unit: string }
  }>
}

interface HODApprovalsProps {
  user: any
  department: string
}

export function HODApprovals({ user, department }: HODApprovalsProps) {
  const [requisitions, setRequisitions] = useState<Requisition[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedReq, setSelectedReq] = useState<Requisition | null>(null)
  const [decision, setDecision] = useState<'approve' | 'reject' | null>(null)
  const [remarks, setRemarks] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)

  const fetchPendingApprovals = useCallback(async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        userId: user?.id || '',
        department: department || '',
        status: 'pending',
      })
      const res = await fetch(`/api/requisitions/hod-approvals?${params}`)
      const json = await res.json()
      setRequisitions(Array.isArray(json) ? json : (json.data || []))
    } catch (err) {
      console.error('Error fetching HOD approvals:', err)
      toast.error('Failed to load pending approvals')
    } finally {
      setLoading(false)
    }
  }, [user, department])

  useEffect(() => {
    fetchPendingApprovals()
  }, [fetchPendingApprovals])

  const handleApprovalSubmit = async () => {
    if (!selectedReq || !decision) return

    try {
      setIsProcessing(true)
      const res = await fetch('/api/requisitions/hod-approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requisitionId: selectedReq.id,
          userId: user?.id,
          decision,
          remarks: remarks || null,
        }),
      })

      const json = await res.json()

      if (!res.ok) {
        toast.error(json.error || 'Failed to process approval')
        return
      }

      toast.success(json.message || `Requisition ${decision}d`)
      setSelectedReq(null)
      setDecision(null)
      setRemarks('')
      fetchPendingApprovals()
    } catch (err) {
      console.error('Approval error:', err)
      toast.error('Failed to process approval')
    } finally {
      setIsProcessing(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-muted-foreground">
          <Clock className="inline h-8 w-8 animate-spin mb-2" />
          <p className="mt-2">Loading pending approvals...</p>
        </CardContent>
      </Card>
    )
  }

  if (requisitions.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-2" />
          <p className="text-muted-foreground">No pending approvals. All requisitions reviewed!</p>
        </CardContent>
      </Card>
    )
  }

  const columns = [
    {
      key: 'requisition_number' as const,
      label: 'Requisition #',
      render: (value: string, row: Requisition) => (
        <button
          onClick={() => setSelectedReq(row)}
          className="text-primary hover:underline font-medium"
        >
          {value}
        </button>
      ),
    },
    {
      key: 'requester_name' as const,
      label: 'Requester',
      render: (_: any, row: Requisition) => (
        <div>
          <div className="font-medium">{row.requester_name}</div>
          <div className="text-xs text-muted-foreground">{row.requester_rank}</div>
        </div>
      ),
    },
    {
      key: 'purpose' as const,
      label: 'Purpose',
      render: (value: string) => <span className="line-clamp-2">{value}</span>,
    },
    {
      key: 'requisition_items' as const,
      label: 'Items',
      render: (_: any, row: Requisition) => (
        <Badge variant="outline">{row.requisition_items?.length || 0} chemicals</Badge>
      ),
    },
    {
      key: 'created_at' as const,
      label: 'Submitted',
      render: (value: string) => new Date(value).toLocaleDateString(),
    },
    {
      key: 'id' as const,
      label: 'Action',
      render: (_: any, row: Requisition) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSelectedReq(row)}
        >
          Review
        </Button>
      ),
    },
  ]

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            Pending Approvals ({requisitions.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable<Requisition>
            columns={columns}
            data={requisitions}
            title="Department Requisition Approvals"
            description="Review and approve requisitions from your staff before they proceed to HO Executive"
          />
        </CardContent>
      </Card>

      {/* Approval Modal */}
      <Dialog open={!!selectedReq} onOpenChange={(open) => !open && setSelectedReq(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review Requisition — {selectedReq?.requisition_number}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Requisition Details */}
            <div className="grid gap-3 bg-muted/50 p-3 rounded-lg">
              <div>
                <div className="text-sm font-medium text-muted-foreground">Requester</div>
                <div className="font-semibold">{selectedReq?.requester_name}</div>
                <div className="text-sm text-muted-foreground">{selectedReq?.requester_rank}</div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">Purpose</div>
                <div className="text-sm">{selectedReq?.purpose}</div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">Submitted</div>
                <div className="text-sm">
                  {selectedReq && new Date(selectedReq.created_at).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Chemical Items */}
            <div>
              <h4 className="font-medium mb-2">Chemical Items Requested</h4>
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Chemical</th>
                      <th className="px-3 py-2 text-left font-medium">Quantity</th>
                      <th className="px-3 py-2 text-left font-medium">Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedReq?.requisition_items?.map((item) => (
                      <tr key={item.id} className="border-t">
                        <td className="px-3 py-2">{item.chemicals?.name}</td>
                        <td className="px-3 py-2">{item.quantity_figures}</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {item.unit_type || item.chemicals?.measurement_unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Remarks Input */}
            <div>
              <label className="text-sm font-medium mb-2 block">Remarks (optional)</label>
              <Textarea
                placeholder="Add any comments or remarks for approval/rejection..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="min-h-[100px]"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 justify-end pt-4">
              <Button
                variant="outline"
                onClick={() => setSelectedReq(null)}
                disabled={isProcessing}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setDecision('reject')
                  handleApprovalSubmit()
                }}
                disabled={isProcessing}
                className="gap-1"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </Button>
              <Button
                onClick={() => {
                  setDecision('approve')
                  handleApprovalSubmit()
                }}
                disabled={isProcessing}
                className="gap-1 bg-green-600 hover:bg-green-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
