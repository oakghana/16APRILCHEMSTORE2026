'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, AlertTriangle, Search, Package, Calendar, ThumbsUp, RefreshCw } from 'lucide-react'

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

      // Fetch all batches and filter client-side
      // This avoids potential RLS issues with server-side filtering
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
          created_at,
          chemicals(name)
        `)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('[AdminBatchApprovalTab] Fetch error:', error)
        toast.error('Failed to load pending batches')
        return
      }

      // Filter to show only pending (status IS NULL or 'Pending')
      const pending = (data || []).filter((batch: any) => 
        batch.inspection_status === null || batch.inspection_status === 'Pending'
      )

      const transformed = pending.map((batch: any) => ({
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
      console.error('[AdminBatchApprovalTab] Exception:', err)
      toast.error('Error loading batch data')
    } finally {
      setLoading(false)
    }
  }

  const handleApproveBatch = async (batch: PendingBatch) => {
    try {
      setApprovingBatch(batch.id)
      const supabase = createClient()

      // Update batch to mark as completed (approved)
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: 5,
          remarks: 'Auto-approved by Admin',
          inspected_at: new Date().toISOString()
        })
        .eq('id', batch.id)

      if (error) throw error

      toast.success(`Batch ${batch.batch_number} approved successfully`)
      
      // Remove from pending list
      setPendingBatches(prev => prev.filter(b => b.id !== batch.id))
    } catch (err: any) {
      console.error('[AdminBatchApprovalTab] Approval error:', err)
      toast.error('Failed to approve batch: ' + err.message)
    } finally {
      setApprovingBatch(null)
    }
  }

  const handleApproveAll = async () => {
    if (pendingBatches.length === 0) {
      toast.info('No pending batches to approve')
      return
    }

    try {
      setApprovingAll(true)
      const supabase = createClient()
      const batchIds = pendingBatches.map(b => b.id)

      // Approve all batches at once
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: 5,
          remarks: 'Auto-approved by Admin',
          inspected_at: new Date().toISOString()
        })
        .in('id', batchIds)

      if (error) throw error

      toast.success(`All ${pendingBatches.length} batches approved successfully`)
      setPendingBatches([])
    } catch (err: any) {
      console.error('[AdminBatchApprovalTab] Bulk approval error:', err)
      toast.error('Failed to approve batches: ' + err.message)
    } finally {
      setApprovingAll(false)
    }
  }

  const filteredBatches = pendingBatches.filter(batch =>
    batch.batch_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
    batch.chemical_name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    )
  }

  if (pendingBatches.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center py-12">
            <CheckCircle2 className="h-16 w-16 text-green-600 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">All Batches Approved</h3>
            <p className="text-gray-600 mb-4">No pending batch approvals at this time.</p>
            <Button 
              onClick={fetchPendingBatches}
              variant="outline"
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header with search and action buttons */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex-1 w-full sm:w-auto">
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search batch number or chemical..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            onClick={fetchPendingBatches}
            variant="outline"
            disabled={loading}
            className="flex-1 sm:flex-none gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button
            onClick={handleApproveAll}
            disabled={filteredBatches.length === 0 || approvingAll}
            className="flex-1 sm:flex-none gap-2 bg-green-600 hover:bg-green-700"
          >
            {approvingAll ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="hidden sm:inline">Approving...</span>
              </>
            ) : (
              <>
                <ThumbsUp className="h-4 w-4" />
                <span className="hidden sm:inline">Approve All</span>
                <Badge variant="secondary" className="ml-1">{filteredBatches.length}</Badge>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Pending batches list */}
      <div className="space-y-3">
        {filteredBatches.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-gray-600">
              No batches match your search
            </CardContent>
          </Card>
        ) : (
          filteredBatches.map(batch => (
            <Card key={batch.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  {/* Batch info */}
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-gray-400" />
                      <span className="font-semibold text-lg">{batch.batch_number}</span>
                      <Badge variant="outline" className="bg-yellow-50">
                        Pending
                      </Badge>
                    </div>
                    <div className="text-sm text-gray-600 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Chemical:</span>
                        <span>{batch.chemical_name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Quantity:</span>
                        <span>{batch.quantity_expected} units</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        <span>{new Date(batch.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action button */}
                  <Button
                    onClick={() => handleApproveBatch(batch)}
                    disabled={approvingBatch === batch.id}
                    className="w-full sm:w-auto gap-2 bg-green-600 hover:bg-green-700"
                  >
                    {approvingBatch === batch.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Approving...
                      </>
                    ) : (
                      <>
                        <ThumbsUp className="h-4 w-4" />
                        Approve
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
