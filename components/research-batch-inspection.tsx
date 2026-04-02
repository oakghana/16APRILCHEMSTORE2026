'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { systemToasts } from '@/components/sleek-toast-notifications'

interface ResearchBatchInspectionProps {
  batchId: number
  chemicalName: string
  batchNumber: string
  onApprovalComplete?: () => void
}

export function ResearchBatchInspection({ batchId, chemicalName, batchNumber, onApprovalComplete }: ResearchBatchInspectionProps) {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [batchData, setBatchData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const [inspectionData, setInspectionData] = useState({
    chemical_rate: 0,
    preparation_method: '',
    usage_notes: '',
    safety_notes: '',
  })

  useEffect(() => {
    fetchUser()
    fetchBatchData()
  }, [batchId])

  const fetchUser = async () => {
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser) {
        const { data: userData } = await supabase
          .from('users')
          .select('*')
          .eq('id', authUser.id)
          .single()
        setUser(userData)
      }
    } catch (err) {
      console.error('[v0] Error fetching user:', err)
    }
  }

  const fetchBatchData = async () => {
    try {
      setIsLoading(true)
      const { data } = await supabase
        .from('inspection_batches')
        .select('*')
        .eq('id', batchId)
        .single()
      setBatchData(data)

      // Load existing research approval data if available
      if (data?.research_inspection_data) {
        setInspectionData(data.research_inspection_data)
      }
    } catch (err) {
      console.error('[v0] Error fetching batch data:', err)
      systemToasts.error('Failed to Load', 'Could not load batch inspection data')
    } finally {
      setIsLoading(false)
    }
  }

  const handleApproveInspection = async () => {
    if (!inspectionData.chemical_rate || inspectionData.chemical_rate <= 0) {
      systemToasts.error('Validation Error', 'Chemical rate must be greater than 0')
      return
    }

    try {
      setIsSaving(true)

      // Update inspection_batches with research approval
      const { error: updateError } = await supabase
        .from('inspection_batches')
        .update({
          research_approval_status: 'approved',
          research_approved_by: user?.id,
          research_approved_at: new Date().toISOString(),
          research_inspection_data: inspectionData,
        })
        .eq('id', batchId)

      if (updateError) throw updateError

      systemToasts.success('Inspection Approved', `Research approval completed for ${chemicalName}`)
      setIsDialogOpen(false)
      if (onApprovalComplete) onApprovalComplete()
      fetchBatchData()
    } catch (err: any) {
      systemToasts.error('Approval Failed', err.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleRejectInspection = async (reason: string) => {
    try {
      setIsSaving(true)

      const { error: updateError } = await supabase
        .from('inspection_batches')
        .update({
          research_approval_status: 'rejected',
          research_approved_by: user?.id,
          research_approved_at: new Date().toISOString(),
          research_inspection_data: {
            ...inspectionData,
            rejection_reason: reason,
          },
        })
        .eq('id', batchId)

      if (updateError) throw updateError

      systemToasts.success('Inspection Rejected', `Research rejection recorded for ${chemicalName}`)
      setIsDialogOpen(false)
      if (onApprovalComplete) onApprovalComplete()
      fetchBatchData()
    } catch (err: any) {
      systemToasts.error('Rejection Failed', err.message)
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Loading...</div>
  }

  const isApproved = batchData?.research_approval_status === 'approved'
  const isRejected = batchData?.research_approval_status === 'rejected'
  const isPending = batchData?.research_approval_status === 'pending' || !batchData?.research_approval_status

  return (
    <>
      <Card className="border-l-4 border-l-blue-500">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-lg">Research Department Inspection</CardTitle>
              <CardDescription>{chemicalName} • Batch {batchNumber}</CardDescription>
            </div>
            {isApproved && (
              <Badge variant="default" className="bg-green-600">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Approved
              </Badge>
            )}
            {isRejected && (
              <Badge variant="destructive">
                <AlertCircle className="h-3 w-3 mr-1" />
                Rejected
              </Badge>
            )}
            {isPending && (
              <Badge variant="outline">Pending</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isPending ? (
            <>
              <Alert>
                <AlertDescription>
                  Please review the chemical and provide rate and usage information to complete the inspection.
                </AlertDescription>
              </Alert>
              <Button onClick={() => setIsDialogOpen(true)} className="w-full">
                Add Research Inspection Details
              </Button>
            </>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground text-xs">Chemical Rate (GH₵)</p>
                  <p className="font-semibold">{batchData?.research_inspection_data?.chemical_rate || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Status</p>
                  <p className="font-semibold">
                    {isApproved ? 'Approved' : isRejected ? 'Rejected' : 'Pending'}
                  </p>
                </div>
              </div>
              {batchData?.research_inspection_data?.preparation_method && (
                <div>
                  <p className="text-muted-foreground text-xs">Preparation Method</p>
                  <p>{batchData.research_inspection_data.preparation_method}</p>
                </div>
              )}
              {batchData?.research_inspection_data?.usage_notes && (
                <div>
                  <p className="text-muted-foreground text-xs">Usage Notes</p>
                  <p>{batchData.research_inspection_data.usage_notes}</p>
                </div>
              )}
              {isRejected && batchData?.research_inspection_data?.rejection_reason && (
                <div className="bg-red-50 border border-red-200 rounded p-2">
                  <p className="text-muted-foreground text-xs">Rejection Reason</p>
                  <p className="text-red-900">{batchData.research_inspection_data.rejection_reason}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inspection Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Research Inspection Details</DialogTitle>
            <DialogDescription>
              Complete inspection details for {chemicalName}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="chemical_rate">Chemical Rate (GH₵) *</Label>
              <Input
                id="chemical_rate"
                type="number"
                step="0.01"
                min="0"
                value={inspectionData.chemical_rate}
                onChange={e => setInspectionData({ ...inspectionData, chemical_rate: parseFloat(e.target.value) || 0 })}
                placeholder="Enter chemical rate"
                required
              />
            </div>

            <div>
              <Label htmlFor="preparation_method">Preparation Method</Label>
              <Input
                id="preparation_method"
                value={inspectionData.preparation_method}
                onChange={e => setInspectionData({ ...inspectionData, preparation_method: e.target.value })}
                placeholder="e.g., Mixing, Dilution, etc."
              />
            </div>

            <div>
              <Label htmlFor="usage_notes">Usage Notes</Label>
              <Textarea
                id="usage_notes"
                value={inspectionData.usage_notes}
                onChange={e => setInspectionData({ ...inspectionData, usage_notes: e.target.value })}
                placeholder="Usage instructions and recommendations"
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="safety_notes">Safety Notes</Label>
              <Textarea
                id="safety_notes"
                value={inspectionData.safety_notes}
                onChange={e => setInspectionData({ ...inspectionData, safety_notes: e.target.value })}
                placeholder="Safety precautions and warnings"
                rows={3}
              />
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => handleRejectInspection('Quality concerns')}
                disabled={isSaving}
              >
                Reject
              </Button>
              <Button
                onClick={handleApproveInspection}
                disabled={isSaving}
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Approve & Submit
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
