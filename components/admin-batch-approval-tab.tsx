'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, RefreshCw, FlaskConical, Calendar, Package, Zap } from 'lucide-react'
import { format } from 'date-fns'

interface InspectedBatch {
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
  const [batches, setBatches] = useState<InspectedBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [approvingId, setApprovingId] = useState<number | null>(null)
  const [approvingAll, setApprovingAll] = useState(false)
  const [user, setUser] = useState<any>(null)

  useEffect(() => {
    // Get current user
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) setUser(data.user)
    })
    loadBatches()
  }, [])

  const loadBatches = useCallback(async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Admin sees batches where storekeeper has COMPLETED the inspection
      // (inspection_status = 'Completed' means storekeeper is done, admin needs to approve)
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`
          id,
          batch_number,
          chemical_id,
          quantity_expected,
          quality_rating,
          remarks,
          inspected_by,
          inspected_at,
          created_at,
          chemicals ( name )
        `)
        .eq('inspection_status', 'Completed')
        .order('inspected_at', { ascending: false })

      if (error) {
        console.error('[AdminBatchApprovalTab] load error:', error.message)
        toast.error('Failed to load inspected batches: ' + error.message)
        return
      }

      const mapped: InspectedBatch[] = (data || []).map((b: any) => ({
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
      console.error('[AdminBatchApprovalTab] exception:', err)
      toast.error('Error loading batches')
    } finally {
      setLoading(false)
    }
  }, [])

  // Approve a single batch — marks it 'Approved' so it can be issued
  const approveBatch = async (batch: InspectedBatch) => {
    try {
      setApprovingId(batch.id)
      const supabase = createClient()
      const now = new Date().toISOString()

      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Approved',
          remarks: (batch.remarks ? batch.remarks + ' | ' : '') + `Admin approved at ${now}`,
        })
        .eq('id', batch.id)

      if (error) {
        toast.error('Failed to approve batch: ' + error.message)
        return
      }

      toast.success(`Batch ${batch.batch_number} approved`)
      loadBatches()
    } catch {
      toast.error('Error approving batch')
    } finally {
      setApprovingId(null)
    }
  }

  // Auto-approve ALL inspected batches via the existing API
  const approveAll = async () => {
    if (batches.length === 0) {
      toast.info('No inspected batches to approve')
      return
    }
    try {
      setApprovingAll(true)

      // Get current user id from supabase profiles table (integer FK)
      const supabase = createClient()
      const { data: profileData } = await supabase
        .from('users')
        .select('id')
        .eq('email', user?.email)
        .maybeSingle()

      const adminUserId = profileData?.id || user?.id

      const res = await fetch('/api/inspections/auto-approve-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminUserId,
          adminNotes: 'Bulk auto-approval from Admin Batch Approvals tab'
        })
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Auto-approve failed')

      toast.success(
        `Auto-approved all batches! (${json.results?.inspectionBatchesUpdated ?? batches.length} updated)`
      )
      loadBatches()
    } catch (err: any) {
      toast.error(err.message || 'Auto-approve failed')
    } finally {
      setApprovingAll(false)
    }
  }

  const qualityLabel = (rating: number | null) => {
    if (!rating) return null
    if (rating >= 8) return { label: 'Excellent', color: 'bg-green-100 text-green-700' }
    if (rating >= 5) return { label: 'Good', color: 'bg-blue-100 text-blue-700' }
    return { label: 'Poor', color: 'bg-red-100 text-red-700' }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading inspected batches...</span>
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <CheckCircle2 className="h-12 w-12 text-green-500 mb-3" />
        <h3 className="font-semibold text-lg mb-1">No Batches Awaiting Approval</h3>
        <p className="text-sm text-muted-foreground mb-4">
          All inspected batches have been approved, or no inspections have been completed yet.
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-base">Inspected Batches Awaiting Approval</h3>
          <p className="text-sm text-muted-foreground">
            {batches.length} batch{batches.length !== 1 ? 'es' : ''} completed by storekeepers — review and approve
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={loadBatches} variant="outline" size="sm" disabled={loading}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button
            onClick={approveAll}
            size="sm"
            disabled={approvingAll || batches.length === 0}
            className="bg-primary text-primary-foreground"
          >
            {approvingAll ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Approving All...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4 mr-2" />
                Auto-Approve All ({batches.length})
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Batch cards */}
      <div className="grid gap-3">
        {batches.map((batch) => {
          const ql = qualityLabel(batch.quality_rating)
          return (
            <Card key={batch.id} className="border">
              <CardContent className="pt-4 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex-1 space-y-2">
                    {/* Batch number + quality */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        {batch.batch_number}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">Inspection Complete</Badge>
                      {ql && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ql.color}`}>
                          Quality: {ql.label} ({batch.quality_rating}/10)
                        </span>
                      )}
                    </div>

                    {/* Chemical & quantity */}
                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <FlaskConical className="h-3.5 w-3.5" />
                        {batch.chemical_name}
                      </span>
                      {batch.quantity_expected && (
                        <span className="flex items-center gap-1">
                          <Package className="h-3.5 w-3.5" />
                          Qty: {batch.quantity_expected}
                        </span>
                      )}
                      {batch.inspected_at && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Inspected: {format(new Date(batch.inspected_at), 'dd MMM yyyy, HH:mm')}
                        </span>
                      )}
                    </div>

                    {/* Remarks */}
                    {batch.remarks && (
                      <p className="text-xs text-muted-foreground italic border-l-2 border-muted pl-2">
                        {batch.remarks}
                      </p>
                    )}
                  </div>

                  {/* Approve button */}
                  <Button
                    onClick={() => approveBatch(batch)}
                    disabled={approvingId === batch.id}
                    size="sm"
                    className="shrink-0"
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
          )
        })}
      </div>
    </div>
  )
}
