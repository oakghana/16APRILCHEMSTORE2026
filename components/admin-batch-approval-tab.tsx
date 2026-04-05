'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react'

export function AdminBatchApprovalTab() {
  const [batches, setBatches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [approvingId, setApprovingId] = useState<number | null>(null)

  useEffect(() => {
    loadBatches()
  }, [])

  const loadBatches = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Simple direct query - no complex filters
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) {
        console.error('[AdminBatchApprovalTab] Error loading batches:', error.message)
        toast.error('Failed to load batches: ' + error.message)
        setBatches([])
        return
      }

      if (!data || data.length === 0) {
        console.log('[AdminBatchApprovalTab] No batches found')
        setBatches([])
        return
      }

      // Filter for pending batches (status is null or 'Pending')
      const pending = data.filter((b: any) => !b.inspection_status || b.inspection_status === 'Pending')
      console.log('[AdminBatchApprovalTab] Found', data.length, 'total, ', pending.length, ' pending')
      
      setBatches(pending)
    } catch (err: any) {
      console.error('[AdminBatchApprovalTab] Exception:', err)
      toast.error('Error loading batches')
      setBatches([])
    } finally {
      setLoading(false)
    }
  }

  const approveBatch = async (batchId: number) => {
    try {
      setApprovingId(batchId)
      const supabase = createClient()

      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({ inspection_status: 'Completed' })
        .eq('id', batchId)

      if (error) {
        toast.error('Failed to approve batch')
        return
      }

      toast.success('Batch approved')
      loadBatches()
    } catch (err) {
      toast.error('Error approving batch')
    } finally {
      setApprovingId(null)
    }
  }

  const approveAllBatches = async () => {
    if (batches.length === 0) {
      toast.info('No pending batches to approve')
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()
      const batchIds = batches.map(b => b.id)

      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({ inspection_status: 'Completed' })
        .in('id', batchIds)

      if (error) {
        toast.error('Failed to approve batches')
        return
      }

      toast.success(`Approved ${batches.length} batches`)
      loadBatches()
    } catch (err) {
      toast.error('Error approving batches')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            All Batches Approved
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">No pending batch approvals at this time.</p>
          <Button onClick={loadBatches} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Pending Batch Approvals ({batches.length})</h3>
        <div className="flex gap-2">
          <Button onClick={loadBatches} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={approveAllBatches} size="sm">
            Approve All
          </Button>
        </div>
      </div>

      <div className="grid gap-3">
        {batches.map((batch: any) => (
          <Card key={batch.id}>
            <CardContent className="pt-6">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="outline">{batch.batch_number}</Badge>
                    <Badge variant="secondary">{batch.inspection_status || 'Pending'}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Chemical ID: {batch.chemical_id} | Quantity: {batch.quantity_expected || 'N/A'}
                  </p>
                  {batch.remarks && (
                    <p className="text-sm mt-2 text-muted-foreground">Remarks: {batch.remarks}</p>
                  )}
                </div>
                <Button
                  onClick={() => approveBatch(batch.id)}
                  disabled={approvingId === batch.id}
                  size="sm"
                >
                  {approvingId === batch.id ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Approving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Approve
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
