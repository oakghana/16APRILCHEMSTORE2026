'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import {
  Loader2, CheckCircle2, AlertTriangle, Search, Package, User,
  Calendar, Zap, Lock, LockOpen, ThumbsUp
} from 'lucide-react'

interface PendingBatch {
  batch_id: number
  batch_number: string
  chemical_id: number
  chemical_name: string
  location_id: number | null
  location_name: string
  expected_quantity: number
  inspection_status: string
  created_at: string
  quality_rating: number | null
  remarks: string | null
}

export function AdminBatchApprovalTab() {
  const [pendingBatches, setPendingBatches] = useState<PendingBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [approvingBatch, setApprovingBatch] = useState<string | null>(null)

  useEffect(() => {
    fetchPendingBatches()
  }, [])

  const fetchPendingBatches = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Fetch batches - match the same query as batch-inspection-workflow
      // Storekeeper queries: .is('inspection_status', null)
      // But we also want batches that are 'Pending' or 'In Progress' (not completed/rejected)
      console.log('[v0] Fetching pending batches from chemical_batch_inspections...')
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`
          id,
          batch_number,
          chemical_id,
          quantity_expected,
          inspection_status,
          quality_rating,
          remarks,
          inspected_at,
          inspected_by,
          created_at,
          chemicals(id, name)
        `)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('[v0] Supabase fetch error:', {
          message: error.message,
          code: error.code,
          details: (error as any).details
        })
        toast.error('Failed to load batches')
        return
      }

      console.log('[v0] Total batches fetched:', data?.length)
      console.log('[v0] Sample batch statuses:', data?.slice(0, 5).map((b: any) => ({ 
        batch: b.batch_number, 
        status: b.inspection_status 
      })))

      // Filter to show only batches pending inspection
      // Include: status is null OR status is 'Pending' OR status is 'In Progress'
      // Exclude: status is 'Completed' or 'Rejected'
      const filtered = (data || []).filter((batch: any) => {
        const status = batch.inspection_status
        // Show batches that are NOT 'Completed' and NOT 'Rejected'
        return status !== 'Completed' && status !== 'Rejected'
      })

      console.log('[v0] Filtered pending batches count:', filtered.length)

      const transformed = filtered.map((batch: any) => ({
        batch_id: batch.id,
        batch_number: batch.batch_number,
        chemical_id: batch.chemical_id,
        chemical_name: batch.chemicals?.name || `Chemical #${batch.chemical_id}`,
        location_id: null,
        location_name: 'Head Office',
        expected_quantity: batch.quantity_expected,
        inspection_status: batch.inspection_status || 'Pending',
        created_at: batch.created_at,
        quality_rating: batch.quality_rating,
        remarks: batch.remarks,
        inspected_by: batch.inspected_by
      }))

      setPendingBatches(transformed)
    } catch (err: any) {
      console.error('[v0] Exception in fetchPendingBatches:', err.message)
      toast.error('Error loading batch data')
    } finally {
      setLoading(false)
    }
  }

  const handleApproveBatch = async (batchId: string) => {
    try {
      setApprovingBatch(batchId)
      const res = await fetch('/api/inspections/approve-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_id: batchId })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Approval failed')

      toast.success(`Batch ${data.batch_number} approved successfully! Chemicals marked for issuance.`)
      fetchPendingBatches()
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve batch')
    } finally {
      setApprovingBatch(null)
    }
  }

  const handleApproveAll = async () => {
    if (pendingBatches.length === 0) {
      toast.error('No pending batches to approve')
      return
    }

    if (!confirm(`Approve all ${pendingBatches.length} pending batches? This will mark all chemicals as approved for issuance.`)) {
      return
    }

    try {
      setLoading(true)
      const res = await fetch('/api/inspections/approve-batch-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Bulk approval failed')

      toast.success(`Successfully approved ${data.approved_count} batches! All chemicals are now approved for issuance.`)
      fetchPendingBatches()
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve batches')
    } finally {
      setLoading(false)
    }
  }

  const filteredBatches = pendingBatches.filter(
    b => b.batch_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
         b.chemical_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
         b.location_name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header with approval button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Batch Inspection Approval</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Approve batches to mark chemicals as approved for use
          </p>
        </div>
        {pendingBatches.length > 0 && (
          <Button
            onClick={handleApproveAll}
            disabled={loading}
            className="gap-2 bg-green-600 hover:bg-green-700 text-white w-full sm:w-auto"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ThumbsUp className="h-4 w-4" />
            )}
            Approve All ({pendingBatches.length})
          </Button>
        )}
      </div>

      {/* Search */}
      {filteredBatches.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by batch, chemical, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-9"
          />
        </div>
      )}

      {/* Pending batches */}
      {filteredBatches.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600 mb-3" />
            <p className="text-lg font-medium">All batches approved!</p>
            <p className="text-sm text-muted-foreground mt-1">
              {pendingBatches.length === 0 && searchTerm === ''
                ? 'No pending batch approvals at this time.'
                : 'No batches match your search.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredBatches.map((batch) => (
            <Card key={batch.batch_id} className="overflow-hidden hover:shadow-sm transition-shadow">
              <CardContent className="p-3 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2 mb-2">
                      <Lock className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {batch.chemical_name}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">
                          Batch: {batch.batch_number}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <User className="h-3 w-3" />
                        <span className="truncate">{batch.location_name}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Package className="h-3 w-3" />
                        {batch.expected_quantity} units
                      </span>
                      {batch.created_at && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(batch.created_at).toLocaleDateString('en-GB')}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-xs">
                        <AlertTriangle className="h-2.5 w-2.5 mr-1" />
                        Pending Approval
                      </Badge>
                      {batch.inspection_status && (
                        <Badge className="text-xs" variant="outline">
                          {batch.inspection_status}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <Button
                    onClick={() => handleApproveBatch(batch.batch_id)}
                    disabled={approvingBatch === batch.batch_id}
                    size="sm"
                    className="gap-2 bg-green-600 hover:bg-green-700 text-white w-full sm:w-auto"
                  >
                    {approvingBatch === batch.batch_id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LockOpen className="h-4 w-4" />
                    )}
                    {approvingBatch === batch.batch_id ? 'Approving...' : 'Approve'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
