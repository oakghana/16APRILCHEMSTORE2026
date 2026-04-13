'use client'

import { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Loader2, CheckCircle2, AlertTriangle, Plus,
  Lock, Unlock, FileSearch, Clock
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { usePagination } from '@/lib/hooks/use-pagination'
import { PaginationControls } from '@/components/ui/pagination-controls'

export function BatchInspectionRequest() {
  const supabase = createClient()
  const [isOpen, setIsOpen] = useState(false)
  const [batches, setBatches] = useState<any[]>([])
  const [isBatchListLoading, setIsBatchListLoading] = useState(false)
  const [selectedBatches, setSelectedBatches] = useState<number[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])
  const [inspectionsLoading, setInspectionsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending')
  const [prepRateDialogOpen, setPrepRateDialogOpen] = useState(false)
  const [selectedInspectionForRate, setSelectedInspectionForRate] = useState<any>(null)
  const [preparationRates, setPreparationRates] = useState<any[]>([])
  const [loadingRates, setLoadingRates] = useState(false)

  useEffect(() => {
    fetchUser()
  }, [])

  useEffect(() => {
    if (user) {
      console.log('[v0] User loaded, fetching inspections for role:', user.user_roles?.name)
      fetchInspections()
      
      const isResearchStaff = user?.user_roles?.name?.toLowerCase().includes('research')
      if (isResearchStaff) {
        const interval = setInterval(fetchInspections, 30000)
        return () => clearInterval(interval)
      }
    }
  }, [user])

  useEffect(() => {
    // Initial load on component mount
    fetchInspections()
  }, [])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch (err) {
      console.error('Auth fetch error:', err)
    }
  }

  const fetchBatches = async () => {
    setIsBatchListLoading(true)
    try {
      let receiptQuery = supabase
        .from('chemical_receipts')
        .select(`
          id,
          batch_number,
          chemical_id,
          location_id,
          number_of_units,
          receipt_date,
          chemicals (id, name, measurement_unit)
        `)
        .order('receipt_date', { ascending: false })

      if (user?.location_id) {
        receiptQuery = receiptQuery.eq('location_id', user.location_id)
      }

      const { data: receipts, error: receiptsError } = await receiptQuery
      if (receiptsError) throw receiptsError

      const availableReceipts = (receipts || [])
        .filter((row: any) => Number(row.number_of_units || 0) > 0)

      if (availableReceipts.length === 0) {
        setBatches([])
        return
      }

      const candidateBatchNumbers = availableReceipts
        .map((row: any) => String(row.batch_number || `RECEIPT-${row.id}`).trim())
        .filter(Boolean)

      const toBatchKey = (value: string) => String(value || '').trim().toUpperCase()
      const candidateBatchKeys = new Set(candidateBatchNumbers.map(toBatchKey))
      const blockedBatchNumbers = new Set<string>()

      if (candidateBatchNumbers.length > 0) {
        // Use server-side status lookup (service-role) so RLS does not hide completed rows.
        try {
          const statusRes = await fetch('/api/inspections/batch-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batch_numbers: candidateBatchNumbers }),
          })

          if (statusRes.ok) {
            const statusMap: Record<string, string> = await statusRes.json()
            Object.entries(statusMap).forEach(([batch, status]) => {
              if (normalizeStatus(status) === 'completed') {
                const key = toBatchKey(batch)
                if (candidateBatchKeys.has(key)) blockedBatchNumbers.add(key)
              }
            })
          }
        } catch (statusErr) {
          console.warn('[v0] Batch status API lookup error:', statusErr)
        }

        // Legacy check for completed batches
        const { data: legacyInspections, error: legacyError } = await supabase
          .from('chemical_batch_inspections')
          .select('batch_number, inspection_status')
          .in('batch_number', candidateBatchNumbers)

        if (legacyError && (legacyError.message || legacyError.code)) {
          console.warn('[v0] Legacy inspection batch lookup skipped:', legacyError.message || legacyError.code)
        }

        ;(legacyInspections || []).forEach((row: any) => {
          const status = normalizeStatus(row?.inspection_status)
          if (status === 'completed' && row.batch_number) {
            blockedBatchNumbers.add(toBatchKey(String(row.batch_number)))
          }
        })
      }

      const eligible = availableReceipts.filter((row: any) => {
        const batchNumber = String(row.batch_number || `RECEIPT-${row.id}`).trim()
        return !blockedBatchNumbers.has(toBatchKey(batchNumber))
      })

      setBatches(eligible)
    } catch (err) {
      console.error('[v0] Batch fetch error:', err)
    } finally {
      setIsBatchListLoading(false)
    }
  }

  const normalizeStatus = (status?: string | null): 'pending' | 'scheduled' | 'completed' | 'rejected' => {
    const normalized = (status || '').toLowerCase().trim()
    if (normalized === 'completed') return 'completed'
    if (normalized === 'rejected') return 'rejected'
    if (normalized === 'scheduled' || normalized === 'in progress') return 'scheduled'
    return 'pending'
  }

  const mergeUniqueInspections = (existing: any[], incoming: any[]) => {
    const byId = new Map<string, any>()
    for (const item of [...existing, ...incoming]) {
      if (!item?.id) continue
      byId.set(String(item.id), item)
    }
    return Array.from(byId.values()).sort((a, b) => {
      const aTime = a?.created_at ? new Date(a.created_at).getTime() : 0
      const bTime = b?.created_at ? new Date(b.created_at).getTime() : 0
      return bTime - aTime
    })
  }

  const fetchLegacyInspections = async () => {
    const { data, error } = await supabase
      .from('chemical_batch_inspections')
      .select(`
        id,
        batch_number,
        inspection_status,
        created_at,
        chemical_id,
        quantity_expected,
        is_locked,
        chemicals (name, measurement_unit)
      `)
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      if (error.message || error.code) {
        console.warn('[v0] Legacy inspection fallback skipped:', error.message || error.code)
      }
      return []
    }

    return (data || []).map((row: any) => ({
      id: `legacy-${row.id}`,
      request_number: row.batch_number || `BATCH-${row.id}`,
      status: normalizeStatus(row.inspection_status),
      created_at: row.created_at,
      inspection_batches: [
        {
          id: `legacy-batch-${row.id}`,
          chemical_id: row.chemical_id,
          expected_quantity: row.quantity_expected || 0,
          is_locked: !!row.is_locked,
          chemicals: {
            name: row.chemicals?.name,
            measurement_unit: row.chemicals?.measurement_unit,
          },
        },
      ],
      confirmed_departments: [],
      rejected_departments: [],
      preparation_rates: [],
    }))
  }

  const fetchInspections = async () => {
    setInspectionsLoading(true)
    try {
      // Load pending first to reduce time-to-content, then merge completed.
      const pendingRes = await fetch('/api/inspections/list', { cache: 'no-store' })
      const pending = pendingRes.ok ? await pendingRes.json() : []
      const normalizedPending = (pending || []).map((item: any) => ({
        ...item,
        status: normalizeStatus(item?.status),
      }))

      setInspections(normalizedPending)
      setInspectionsLoading(false)

      const completedRes = await fetch('/api/inspections/completed', { cache: 'no-store' })
      const completed = completedRes.ok ? await completedRes.json() : []
      const normalizedCompleted = (completed || []).map((item: any) => ({
        ...item,
        status: normalizeStatus(item?.status),
      }))

      const merged = mergeUniqueInspections(normalizedPending, normalizedCompleted)

      if (merged.length === 0) {
        const legacyRows = await fetchLegacyInspections()
        setInspections(legacyRows)
      } else {
        setInspections(merged)
      }
    } catch (err) {
      console.error('[v0] Failed to fetch inspections:', err)
      // Don't show error toast for initial load, just log it
    } finally {
      setInspectionsLoading(false)
    }
  }

  const openCreateRequestDialog = async () => {
    setIsOpen(true)
    if (batches.length === 0 && !isBatchListLoading) {
      await fetchBatches()
    }
  }

  const handleToggleBatch = (batchId: number) => {
    setSelectedBatches(prev =>
      prev.includes(batchId)
        ? prev.filter(id => id !== batchId)
        : [...prev, batchId]
    )
  }

  const handleCreateInspection = async () => {
    if (selectedBatches.length === 0) {
      toast.error('Please select at least one batch')
      return
    }

    // Get location_id from first selected batch
    const firstSelectedBatchId = selectedBatches[0]
    const firstSelectedBatch = batches.find(b => b.id === firstSelectedBatchId)
    
    if (!user?.id || !firstSelectedBatch?.location_id) {
      toast.error('Missing user or location information')
      return
    }

    setIsLoading(true)
    try {
      const payload = {
        userId: user.id,
        locationId: firstSelectedBatch.location_id,
        selectedReceiptIds: selectedBatches,
        notes,
      }

      const response = await fetch('/api/inspections/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to create')

      toast.success('Inspection request created successfully')

      setIsOpen(false)
      setSelectedBatches([])
      setNotes('')
      
      fetchInspections()
    } catch (err) {
      console.error('[v0] Creation error:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to create inspection')
    } finally {
      setIsLoading(false)
    }
  }

  const getStatusCfg = (status: string) => {
    const configs: Record<string, any> = {
      pending: {
        label: 'Pending',
        dot: 'bg-yellow-400',
        bg: 'bg-yellow-50',
        text: 'text-yellow-700 border-yellow-200',
      },
      scheduled: {
        label: 'Scheduled',
        dot: 'bg-blue-400',
        bg: 'bg-blue-50',
        text: 'text-blue-700 border-blue-200',
      },
      completed: {
        label: 'Completed',
        dot: 'bg-green-400',
        bg: 'bg-green-50',
        text: 'text-green-700 border-green-200',
      },
      rejected: {
        label: 'Rejected',
        dot: 'bg-red-400',
        bg: 'bg-red-50',
        text: 'text-red-700 border-red-200',
      },
    }
    return configs[status] || configs.pending
  }

  const pendingInspections = useMemo(
    () => inspections.filter((i: any) => i.status === 'pending' || i.status === 'scheduled'),
    [inspections],
  )
  const completedInspections = useMemo(
    () => inspections.filter((i: any) => i.status === 'completed'),
    [inspections],
  )
  const pendingPagination = usePagination(pendingInspections, { defaultPageSize: 6 })
  const completedPagination = usePagination(completedInspections, { defaultPageSize: 6 })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Batch Inspection Confirmation</h2>
        <Button onClick={openCreateRequestDialog} size="sm">
          <Plus className="h-4 w-4 mr-2" />
          New Request
        </Button>
      </div>

      {inspectionsLoading ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Loader2 className="h-8 w-8 text-muted-foreground mx-auto mb-2 animate-spin" />
            <p className="text-muted-foreground">Loading inspections...</p>
          </CardContent>
        </Card>
      ) : inspections.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <FileSearch className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-muted-foreground">No inspections yet</p>
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as 'pending' | 'completed')} className="space-y-3">
          <TabsList className="w-full">
            <TabsTrigger value="pending" className="flex-1">
              Pending
            </TabsTrigger>
            <TabsTrigger value="completed" className="flex-1">
              Completed
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-3">
            {(() => {
              if (pendingInspections.length === 0) {
                return (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <p className="text-muted-foreground">No pending inspections</p>
                    </CardContent>
                  </Card>
                )
              }

              return (
                <>
                <div className="rounded-lg border bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
                  Showing {pendingPagination.startIndex + 1}-{pendingPagination.endIndex} of {pendingInspections.length} pending inspections
                </div>
                {pendingPagination.paginatedItems.map(inspection => {
                const cfg = getStatusCfg(inspection.status)
                
                return (
                  <Card key={inspection.id} className="border transition-shadow">
                    <CardContent className="p-0">
                      <div className="flex items-start justify-between px-4 pt-4 pb-3">
                        <div className="flex items-start gap-3">
                          <div className={cn('mt-0.5 w-2 h-2 rounded-full flex-shrink-0', cfg.dot)} />
                          <div>
                            <p className="text-sm font-semibold tracking-tight text-foreground">
                              {inspection.request_number}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <Clock className="h-3 w-3 text-muted-foreground" />
                              <span className="text-xs text-muted-foreground">
                                {new Date(inspection.created_at).toLocaleDateString('en-GB')}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn('text-xs border px-2 py-0.5', cfg.bg, cfg.text)}
                        >
                          {cfg.label}
                        </Badge>
                      </div>

                      {inspection.inspection_batches?.length > 0 && (
                        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
                          {inspection.inspection_batches.map((batch: any) => (
                            <span
                              key={batch.id}
                              className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md font-mono"
                            >
                              {batch.is_locked
                                ? <Lock className="h-2.5 w-2.5 text-orange-500" />
                                : <Unlock className="h-2.5 w-2.5 text-slate-400" />
                              }
                              {batch.chemicals?.name ?? `#${batch.chemical_id}`}
                              {batch.expected_quantity > 0 && (
                                <span className="text-slate-500">
                                  ({batch.expected_quantity} {batch.chemicals?.measurement_unit ?? ''})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {inspection.confirmed_departments && (inspection.confirmed_departments.length > 0 || inspection.rejected_departments?.length > 0) && (
                        <div className="px-4 pb-3 border-t pt-3">
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Confirmations:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {inspection.confirmed_departments?.map((dept: string) => (
                              <Badge
                                key={`confirmed-${dept}`}
                                variant="outline"
                                className="bg-green-50 text-green-700 border-green-200 text-xs flex items-center gap-1"
                              >
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                {dept}
                              </Badge>
                            ))}
                            {inspection.rejected_departments?.map((dept: string) => (
                              <Badge
                                key={`rejected-${dept}`}
                                variant="outline"
                                className="bg-red-50 text-red-700 border-red-200 text-xs flex items-center gap-1"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {dept}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
                })}
                <PaginationControls
                  currentPage={pendingPagination.currentPage}
                  pageSize={pendingPagination.pageSize}
                  totalItems={pendingPagination.totalItems}
                  totalPages={pendingPagination.totalPages}
                  startIndex={pendingPagination.startIndex}
                  endIndex={pendingPagination.endIndex}
                  onPageChange={pendingPagination.setCurrentPage}
                  onPageSizeChange={pendingPagination.setPageSize}
                  pageSizeOptions={[3, 6, 9, 12]}
                  itemLabel="pending inspections"
                />
                </>
              )
            })()}
          </TabsContent>

          <TabsContent value="completed" className="space-y-3">
            {(() => {
              if (completedInspections.length === 0) {
                return (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <p className="text-muted-foreground">No completed inspections</p>
                    </CardContent>
                  </Card>
                )
              }

              return (
                <>
                <div className="rounded-lg border bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
                  Showing {completedPagination.startIndex + 1}-{completedPagination.endIndex} of {completedInspections.length} completed inspections
                </div>
                {completedPagination.paginatedItems.map(inspection => {
                const cfg = getStatusCfg(inspection.status)
                
                return (
                  <Card key={inspection.id} className="border transition-shadow">
                    <CardContent className="p-0">
                      <div className="flex items-start justify-between px-4 pt-4 pb-3">
                        <div className="flex items-start gap-3">
                          <div className={cn('mt-0.5 w-2 h-2 rounded-full flex-shrink-0', cfg.dot)} />
                          <div>
                            <p className="text-sm font-semibold tracking-tight text-foreground">
                              {inspection.request_number}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <Clock className="h-3 w-3 text-muted-foreground" />
                              <span className="text-xs text-muted-foreground">
                                {new Date(inspection.created_at).toLocaleDateString('en-GB')}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn('text-xs border px-2 py-0.5', cfg.bg, cfg.text)}
                        >
                          {cfg.label}
                        </Badge>
                      </div>

                      {inspection.inspection_batches?.length > 0 && (
                        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
                          {inspection.inspection_batches.map((batch: any) => (
                            <span
                              key={batch.id}
                              className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md font-mono"
                            >
                              {batch.is_locked
                                ? <Lock className="h-2.5 w-2.5 text-orange-500" />
                                : <Unlock className="h-2.5 w-2.5 text-slate-400" />
                              }
                              {batch.chemicals?.name ?? `#${batch.chemical_id}`}
                              {batch.expected_quantity > 0 && (
                                <span className="text-slate-500">
                                  ({batch.expected_quantity} {batch.chemicals?.measurement_unit ?? ''})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {inspection.preparation_rates && inspection.preparation_rates.length > 0 && (
                        <div className="px-4 pb-3 border-t pt-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground">Preparation Rates:</p>
                          <div className="space-y-2">
                            {inspection.preparation_rates.map((rate: any, idx: number) => {
                               const linkedRateStatus = inspection.status === 'completed'
                                 ? 'completed'
                                 : (rate.status || 'pending')
                               const resolvedBatchNumber = rate.batch_number ||
                                 inspection.inspection_batches?.find((b: any) => b.chemical_id === rate.chemical_id)?.batch_number ||
                                 'N/A'

                               return (
                                 <div
                                   key={rate.id || idx}
                                   className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 space-y-1.5 text-xs"
                                 >
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-blue-900">
                                     Batch: {resolvedBatchNumber}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      'text-xs',
                                      linkedRateStatus === 'completed'
                                        ? 'bg-green-50 text-green-700 border-green-200'
                                        : linkedRateStatus === 'rejected'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                                    )}
                                  >
                                    {linkedRateStatus.charAt(0).toUpperCase() + linkedRateStatus.slice(1)}
                                  </Badge>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {rate.preparation_rate && (
                                    <div>
                                      <p className="text-muted-foreground">Rate</p>
                                      <p className="font-semibold text-blue-900">
                                        {rate.preparation_rate} {rate.rate_unit}
                                      </p>
                                    </div>
                                  )}
                                  {rate.concentration_percentage && (
                                    <div>
                                      <p className="text-muted-foreground">Concentration</p>
                                      <p className="font-semibold text-blue-900">
                                        {rate.concentration_percentage}%
                                      </p>
                                    </div>
                                  )}
                                  {rate.recommended_volume_per_hectare && (
                                    <div>
                                      <p className="text-muted-foreground">Per Hectare</p>
                                      <p className="font-semibold text-blue-900">
                                        {rate.recommended_volume_per_hectare} L/ha
                                      </p>
                                    </div>
                                  )}
                                  {rate.dilution_ratio && (
                                    <div>
                                      <p className="text-muted-foreground">Dilution Ratio</p>
                                      <p className="font-semibold text-blue-900">
                                        {rate.dilution_ratio}
                                      </p>
                                    </div>
                                  )}
                                </div>
                                {rate.application_method && (
                                  <div className="pt-1 border-t border-blue-200">
                                    <p className="text-muted-foreground">Application</p>
                                    <p className="text-blue-900">{rate.application_method}</p>
                                  </div>
                                )}
                                {rate.remarks && (
                                  <div className="pt-1 border-t border-blue-200">
                                    <p className="text-muted-foreground">Remarks</p>
                                    <p className="text-blue-900">{rate.remarks}</p>
                                  </div>
                                )}
                                {rate.storekeeper_confirmation && (
                                  <div className="pt-1 flex items-center gap-1 text-green-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span className="text-xs font-semibold">Confirmed by Storekeeper</span>
                                  </div>
                                )}
                              </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {inspection.confirmed_departments && (inspection.confirmed_departments.length > 0 || inspection.rejected_departments?.length > 0) && (
                        <div className="px-4 pb-3 border-t pt-3">
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Confirmations:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {inspection.confirmed_departments?.map((dept: string) => (
                              <Badge
                                key={`confirmed-${dept}`}
                                variant="outline"
                                className="bg-green-50 text-green-700 border-green-200 text-xs flex items-center gap-1"
                              >
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                {dept}
                              </Badge>
                            ))}
                            {inspection.rejected_departments?.map((dept: string) => (
                              <Badge
                                key={`rejected-${dept}`}
                                variant="outline"
                                className="bg-red-50 text-red-700 border-red-200 text-xs flex items-center gap-1"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {dept}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
                })}
                <PaginationControls
                  currentPage={completedPagination.currentPage}
                  pageSize={completedPagination.pageSize}
                  totalItems={completedPagination.totalItems}
                  totalPages={completedPagination.totalPages}
                  startIndex={completedPagination.startIndex}
                  endIndex={completedPagination.endIndex}
                  onPageChange={completedPagination.setCurrentPage}
                  onPageSizeChange={completedPagination.setPageSize}
                  pageSizeOptions={[3, 6, 9, 12]}
                  itemLabel="completed inspections"
                />
                </>
              )
            })()}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Inspection Request</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 max-h-96 overflow-y-auto">
            {isBatchListLoading ? (
              <div className="py-8 text-center text-muted-foreground">
                <Loader2 className="h-5 w-5 mx-auto mb-2 animate-spin" />
                Loading receipted batches...
              </div>
            ) : batches.length === 0 ? (
              <div className="p-4 rounded-lg border border-blue-200 bg-blue-50">
                <p className="text-sm text-blue-900">
                  <strong>No uninspected batches available</strong>
                </p>
                <p className="text-xs text-blue-700 mt-1">
                  All receipt batches have either been inspected or are currently in an inspection workflow. 
                  Once inspection is completed for a batch, its chemicals are marked as inspected and will no longer appear here for re-inspection.
                </p>
              </div>
            ) : (
              batches.map((batch) => (
                <div
                  key={batch.id}
                  onClick={() => handleToggleBatch(batch.id)}
                  className={cn(
                    'p-3 rounded-lg border-2 cursor-pointer transition-colors',
                    selectedBatches.includes(batch.id)
                      ? 'border-primary bg-primary/5'
                      : 'border-muted'
                  )}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold">{batch.chemicals?.name}</p>
                      <p className="text-sm text-muted-foreground">
                        Batch: {batch.batch_number || `RECEIPT-${batch.id}`} • Qty: {batch.number_of_units} {batch.chemicals?.measurement_unit}
                      </p>
                    </div>
                    <div
                      className={cn(
                        'w-5 h-5 rounded border-2 flex items-center justify-center',
                        selectedBatches.includes(batch.id)
                          ? 'bg-primary border-primary'
                          : 'border-muted'
                      )}
                    >
                      {selectedBatches.includes(batch.id) && (
                        <CheckCircle2 className="h-4 w-4 text-white" />
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Additional Notes</Label>
            <Textarea
              id="notes"
              placeholder="Add any notes for the inspection..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-24"
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateInspection}
              disabled={isLoading || selectedBatches.length === 0}
            >
              {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
