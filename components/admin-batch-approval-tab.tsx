'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import {
  Loader2, CheckCircle2, AlertTriangle, Search, Package, User,
  Calendar, Lock, LockOpen, ThumbsUp
} from 'lucide-react'

interface PendingBatch {
  id: number
  batch_number: string
  chemical_id: number
  chemical_name: string
  quantity_expected: number
  inspection_status: string | null
  created_at: string
  quality_rating: number | null
  remarks: string | null
}

export function AdminBatchApprovalTab() {
  const [pendingBatches, setPendingBatches] = useState<PendingBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [approvingBatch, setApprovingBatch] = useState<number | null>(null)
  const [approvingAll, setApprovingAll] = useState(false)

  useEffect(() => {
    fetchPendingBatches()
  }, [])

  const fetchPendingBatches = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Use exact same query as batch-inspection-workflow for pending batches
      // Query: inspection_status IS NULL (pending inspection)
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`*, chemicals(name)`)
        .is('inspection_status', null)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching batches:', error)
        toast.error('Failed to load pending batches')
        return
      }

      const transformed = (data || []).map((batch: any) => ({
        id: batch.id,
        batch_number: batch.batch_number,
        chemical_id: batch.chemical_id,
        chemical_name: batch.chemicals?.name || `Chemical #${batch.chemical_id}`,
        quantity_expected: batch.quantity_expected,
        inspection_status: batch.inspection_status,
        created_at: batch.created_at,
        quality_rating: batch.quality_rating,
        remarks: batch.remarks
      }))

      setPendingBatches(transformed)
    } catch (err: any) {
      console.error('Exception in fetchPendingBatches:', err)
      toast.error('Error loading batch data')
    } finally {
      setLoading(false)
    }
  }

  const handleApproveBatch = async (batch: PendingBatch) => {
    try {
      setApprovingBatch(batch.id)
      const supabase = createClient()

      // Update inspection_status to 'Completed' (same as storekeeper does)
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: 5,
          remarks: 'Auto-approved by Admin',
          inspected_at: new Date().toISOString()
        })
        .eq('id', batch.id)

      if (error) {
        throw error
      }

      toast.success(`Batch ${batch.batch_number} approved successfully!`)
      fetchPendingBatches()
    } catch (err: any) {
      console.error('Error approving batch:', err)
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

    if (!confirm(`Approve all ${pendingBatches.length} pending batches? This action cannot be undone.`)) {
      return
    }

    try {
      setApprovingAll(true)
      const supabase = createClient()

      // Update all batches with null inspection_status to 'Completed'
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: 5,
          remarks: 'Bulk auto-approved by Admin',
          inspected_at: new Date().toISOString()
        })
        .is('inspection_status', null)

      if (error) {
        throw error
      }

      toast.success(`Successfully approved all ${pendingBatches.length} batches!`)
      fetchPendingBatches()
    } catch (err: any) {
      console.error('Error bulk approving batches:', err)
      toast.error(err.message || 'Failed to approve batches')
    } finally {
      setApprovingAll(false)
    }
  }

  const filteredBatches = pendingBatches.filter(
    b => b.batch_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
         b.chemical_name.toLowerCase().includes(searchTerm.toLowerCase())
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
      {/* Header */}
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
            disabled={approvingAll}
            className="gap-2 bg-green-600 hover:bg-green-700 text-white w-full sm:w-auto"
          >
            {approvingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ThumbsUp className="h-4 w-4" />
            )}
            Approve All ({pendingBatches.length})
          </Button>
        )}
      </div>

      {/* Search */}
      {pendingBatches.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by batch or chemical..."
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
            <Card key={batch.id} className="overflow-hidden hover:shadow-sm transition-shadow">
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
                        <Package className="h-3 w-3" />
                        {batch.quantity_expected} units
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
                    </div>
                  </div>

                  <Button
                    onClick={() => handleApproveBatch(batch)}
                    disabled={approvingBatch === batch.id}
                    size="sm"
                    className="gap-2 bg-green-600 hover:bg-green-700 text-white w-full sm:w-auto"
                  >
                    {approvingBatch === batch.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LockOpen className="h-4 w-4" />
                    )}
                    {approvingBatch === batch.id ? 'Approving...' : 'Approve'}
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
