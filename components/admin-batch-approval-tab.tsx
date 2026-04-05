'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, RefreshCw, FlaskConical, Calendar, Star, Zap, ClipboardList } from 'lucide-react'
import { format } from 'date-fns'

interface BatchRecord {
  id: number
  batch_number: string
  chemical_id: number
  chemical_name: string
  quantity_expected: number | null
  quality_rating: number | null
  remarks: string | null
  inspected_by: number | null
  inspected_at: string | null
  created_at: string
}

export function AdminBatchApprovalTab() {
  const [batches, setBatches] = useState<BatchRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [approvingId, setApprovingId] = useState<number | null>(null)
  const [approvingAll, setApprovingAll] = useState(false)

  const loadBatches = useCallback(async () => {
    setLoading(true)
    try {
      const supabase = createClient()

      // Use exact same select string as batch-inspection-workflow (storekeeper)
      // but filter for 'Completed' — storekeeper sets status to 'Completed' after inspecting
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`*, chemicals(name), chemical_receipts(number_of_units, receipt_date, expiry_date, suppliers(name))`)
        .eq('inspection_status', 'Completed')
        .order('inspected_at', { ascending: false })

      if (error) {
        console.error('[v0] loadBatches error:', error.message)
        toast.error('Failed to load batches: ' + error.message)
        return
      }

      const mapped: BatchRecord[] = (data || []).map((b: any) => ({
        id: b.id,
        batch_number: b.batch_number,
        chemical_id: b.chemical_id,
        chemical_name: b.chemicals?.name || `Chemical #${b.chemical_id}`,
        quantity_expected: b.quantity_expected,
        quality_rating: b.quality_rating,
        remarks: b.remarks,
        inspected_by: b.inspected_by,
        inspected_at: b.inspected_at,
        created_at: b.created_at,
      }))

      setBatches(mapped)
    } catch (err: any) {
      console.error('[v0] loadBatches exception:', err.message)
      toast.error('Error loading batches')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBatches()
  }, [loadBatches])

  const approveBatch = async (batch: BatchRecord) => {
    setApprovingId(batch.id)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({ inspection_status: 'Approved' })
        .eq('id', batch.id)

      if (error) throw error
      toast.success(`Batch ${batch.batch_number} approved`)
      loadBatches()
    } catch (err: any) {
      toast.error('Failed to approve: ' + err.message)
    } finally {
      setApprovingId(null)
    }
  }

  const approveAll = async () => {
    if (batches.length === 0) return
    setApprovingAll(true)
    try {
      const supabase = createClient()
      const ids = batches.map((b) => b.id)
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({ inspection_status: 'Approved' })
        .in('id', ids)

      if (error) throw error
      toast.success(`${ids.length} batch${ids.length !== 1 ? 'es' : ''} approved`)
      loadBatches()
    } catch (err: any) {
      toast.error('Failed to approve all: ' + err.message)
    } finally {
      setApprovingAll(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-primary mr-3" />
        <span className="text-muted-foreground">Loading inspected batches...</span>
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
        <div className="h-14 w-14 rounded-full bg-green-50 flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8 text-green-500" />
        </div>
        <h3 className="font-semibold text-base">No Batches Awaiting Approval</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          Batches appear here once a storekeeper completes their inspection. Check back after inspections are done.
        </p>
        <Button onClick={loadBatches} variant="outline" size="sm">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          <div>
            <p className="font-semibold text-sm">
              {batches.length} Batch{batches.length !== 1 ? 'es' : ''} Ready for Approval
            </p>
            <p className="text-xs text-muted-foreground">Storekeeper inspections completed — awaiting admin sign-off</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={loadBatches} variant="outline" size="sm" disabled={loading}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={approveAll} size="sm" disabled={approvingAll}>
            {approvingAll ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving...</>
            ) : (
              <><Zap className="h-4 w-4 mr-2" />Auto-Approve All ({batches.length})</>
            )}
          </Button>
        </div>
      </div>

      {/* Batch list */}
      <div className="divide-y rounded-lg border">
        {batches.map((batch) => (
          <div key={batch.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold">{batch.batch_number}</span>
                <Badge variant="secondary" className="text-xs">Inspected</Badge>
                {batch.quality_rating !== null && (
                  <span className="flex items-center gap-1 text-xs text-amber-600 font-medium">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {batch.quality_rating}/10
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <FlaskConical className="h-3 w-3" />
                  {batch.chemical_name}
                </span>
                {batch.inspected_at && (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {format(new Date(batch.inspected_at), 'dd MMM yyyy, HH:mm')}
                  </span>
                )}
              </div>
              {batch.remarks && (
                <p className="text-xs text-muted-foreground italic border-l-2 pl-2 border-muted truncate max-w-md">
                  {batch.remarks}
                </p>
              )}
            </div>
            <Button
              size="sm"
              onClick={() => approveBatch(batch)}
              disabled={approvingId === batch.id}
              className="shrink-0"
            >
              {approvingId === batch.id ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Approving...</>
              ) : (
                <><CheckCircle2 className="h-4 w-4 mr-2" />Approve</>
              )}
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
