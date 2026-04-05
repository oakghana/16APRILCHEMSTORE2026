'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, RefreshCw, FlaskConical, Calendar, Star, ClipboardList } from 'lucide-react'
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

      // Step 1: Fetch inspected batches (status = 'Completed')
      const { data: batchData, error: batchError } = await supabase
        .from('chemical_batch_inspections')
        .select('*')
        .eq('inspection_status', 'Completed')
        .order('inspected_at', { ascending: false })

      if (batchError) {
        console.error('[v0] Error fetching batches:', batchError.message)
        toast.error('Failed to load batches')
        return
      }

      if (!batchData || batchData.length === 0) {
        setBatches([])
        return
      }

      // Step 2: Get unique chemical IDs and fetch their names
      const chemicalIds = [...new Set(batchData.map(b => b.chemical_id))]
      const { data: chemicals, error: chemError } = await supabase
        .from('chemicals')
        .select('id, name')
        .in('id', chemicalIds)

      if (chemError) {
        console.error('[v0] Error fetching chemicals:', chemError.message)
        toast.error('Failed to load chemical names')
        return
      }

      // Step 3: Create a map of chemical_id -> name for quick lookup
      const chemicalMap = new Map((chemicals || []).map(c => [c.id, c.name]))

      // Step 4: Map batches with chemical names
      const mapped: BatchRecord[] = (batchData || []).map((b: any) => ({
        id: b.id,
        batch_number: b.batch_number,
        chemical_id: b.chemical_id,
        chemical_name: chemicalMap.get(b.chemical_id) || `Chemical #${b.chemical_id}`,
        quantity_expected: b.quantity_expected,
        quality_rating: b.quality_rating,
        remarks: b.remarks,
        inspected_by: b.inspected_by,
        inspected_at: b.inspected_at,
        created_at: b.created_at
      }))

      setBatches(mapped)
    } catch (err) {
      console.error('[v0] Exception in loadBatches:', err)
      toast.error('Error loading batches')
    } finally {
      setLoading(false)
    }
  }, [])

  const approveBatch = useCallback(async (batchId: number) => {
    try {
      setApprovingId(batchId)
      const supabase = createClient()

      // Call the auto-approve-all endpoint to properly approve
      const response = await fetch('/api/inspections/auto-approve-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_ids: [batchId] })
      })

      if (!response.ok) {
        const error = await response.json()
        toast.error('Failed to approve: ' + (error.message || 'Unknown error'))
        return
      }

      toast.success('Batch approved successfully')
      await loadBatches()
    } catch (err) {
      console.error('[v0] Error approving batch:', err)
      toast.error('Error approving batch')
    } finally {
      setApprovingId(null)
    }
  }, [loadBatches])

  const approveAllBatches = useCallback(async () => {
    try {
      setApprovingAll(true)
      const batchIds = batches.map(b => b.id)

      if (batchIds.length === 0) {
        toast.info('No batches to approve')
        return
      }

      const response = await fetch('/api/inspections/auto-approve-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_ids: batchIds })
      })

      if (!response.ok) {
        const error = await response.json()
        toast.error('Failed to approve: ' + (error.message || 'Unknown error'))
        return
      }

      toast.success(`${batchIds.length} batches approved successfully`)
      await loadBatches()
    } catch (err) {
      console.error('[v0] Error approving all batches:', err)
      toast.error('Error approving batches')
    } finally {
      setApprovingAll(false)
    }
  }, [batches, loadBatches])

  useEffect(() => {
    loadBatches()
  }, [loadBatches])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-green-600" />
        <span className="ml-2">Loading batches...</span>
      </div>
    )
  }

  if (batches.length === 0) {
    return (
      <div className="text-center py-12">
        <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">All Batches Approved</h3>
        <p className="text-gray-600 mb-6">All inspected batches have been approved, or no inspections have been completed yet.</p>
        <Button onClick={loadBatches} variant="outline">
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Batch Inspection Approval</h2>
          <p className="text-gray-600 mt-1">{batches.length} batch(es) awaiting your approval</p>
        </div>
        <Button 
          onClick={approveAllBatches} 
          disabled={approvingAll || batches.length === 0}
          className="bg-green-600 hover:bg-green-700"
        >
          {approvingAll ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Approving All...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 mr-2" />
              Approve All ({batches.length})
            </>
          )}
        </Button>
      </div>

      <div className="grid gap-4">
        {batches.map((batch) => (
          <div key={batch.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-start gap-2 mb-2">
                  <Badge variant="secondary">{batch.batch_number}</Badge>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <FlaskConical className="w-4 h-4 text-blue-600" />
                    <span className="font-medium">{batch.chemical_name}</span>
                  </div>
                  {batch.quantity_expected && (
                    <div className="text-sm text-gray-600">
                      Quantity: {batch.quantity_expected} units
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="space-y-2">
                  {batch.quality_rating !== null && (
                    <div className="flex items-center gap-2 text-sm">
                      <Star className="w-4 h-4 text-yellow-600" />
                      <span>Quality Rating: {batch.quality_rating}/10</span>
                    </div>
                  )}
                  {batch.inspected_at && (
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="w-4 h-4 text-gray-600" />
                      <span>Inspected: {format(new Date(batch.inspected_at), 'MMM dd, yyyy')}</span>
                    </div>
                  )}
                  {batch.remarks && (
                    <div className="flex items-start gap-2 text-sm">
                      <ClipboardList className="w-4 h-4 text-gray-600 mt-0.5" />
                      <span className="text-gray-600 italic">{batch.remarks}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <Button
                onClick={() => approveBatch(batch.id)}
                disabled={approvingId === batch.id}
                className="bg-green-600 hover:bg-green-700"
              >
                {approvingId === batch.id ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Approving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Approve
                  </>
                )}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
