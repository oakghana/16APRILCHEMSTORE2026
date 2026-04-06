'use client'

import { useState, useEffect } from 'react'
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
  Loader2, CheckCircle2, AlertTriangle, Plus, Phone, Mail, User,
  FlaskConical, Package, MapPin, Clock, ChevronRight, Layers,
  Lock, Unlock, FileSearch, ArrowRight, Circle, Zap, RefreshCw
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  notifyInspectionScheduled,
  notifyInspectionPending,
  notifyBatchesReadyForInspection,
  notifyPreparationRateAwaitingStorekeeper,
} from '@/lib/workflow-notifications'

export function BatchInspectionRequest() {
  const supabase = createClient()
  const [isOpen, setIsOpen] = useState(false)
  const [batches, setBatches] = useState<any[]>([])
  const [selectedBatches, setSelectedBatches] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<'pending' | 'completed'>('pending')

  // Preparation rate state
  const [prepRateDialogOpen, setPrepRateDialogOpen] = useState(false)
  const [selectedInspectionForRate, setSelectedInspectionForRate] = useState<any>(null)
  const [preparationRates, setPreparationRates] = useState<any[]>([])
  const [loadingRates, setLoadingRates] = useState(false)
  const [isAutoApproving, setIsAutoApproving] = useState(false)
  
  const isAdmin = user?.user_roles?.name === 'Admin'

  useEffect(() => {
    fetchUser()
    fetchBatches()
  }, [])

  // Fetch inspections when user is loaded
  useEffect(() => {
    if (user) {
      console.log('[v0] User loaded, fetching inspections for role:', user.user_roles?.name)
      fetchInspections()
      
      // For research staff, auto-refresh every 30 seconds to check for newly completed batches
      const isResearchStaff = user?.user_roles?.name?.toLowerCase().includes('research')
      if (isResearchStaff) {
        const interval = setInterval(fetchInspections, 30000)
        return () => clearInterval(interval)
      }
    }
  }, [user])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch (err) {
      console.error('Auth fetch error:', err)
    }
  }

  const fetchBatches = async () => {
    try {
      const { data: nsawamLoc } = await supabase
        .from('qcc_locations')
        .select('id')
        .ilike('name', '%Nsawam%')
        .maybeSingle()

      const { data: hoLocs } = await supabase
        .from('qcc_locations')
        .select('id')
        .in('type', ['head_office', 'central', 'ho'])

      const allowedLocationIds = [
        ...(nsawamLoc ? [nsawamLoc.id] : []),
        ...(hoLocs?.map((l: any) => l.id) || []),
      ]

      let query = supabase
        .from('chemical_stock')
        .select(`id, chemical_id, location_id, current_stock, chemicals(id, name, measurement_unit), qcc_locations(id, name)`)
        .gt('current_stock', 0)
        .order('chemical_id', { ascending: true })

      if (allowedLocationIds.length > 0) {
        query = query.in('location_id', allowedLocationIds)
      }

      const { data: allStock, error } = await query
      if (error) throw error

      // Get chemicals that have been inspected and completed
      // Join with inspection_requests to only get completed inspections
      const { data: completedInspections } = await supabase
        .from('inspection_batches')
        .select('chemical_id, location_id')
        .eq('is_locked', true)

      // Also get chemicals that are currently being inspected (in pending/scheduled requests)
      const { data: pendingInspections } = await supabase
        .from('inspection_batches')
        .select('chemical_id, location_id, inspection_id, inspection_requests(status)')
        .eq('is_locked', true)

      // Build sets of inspected chemical-location combinations
      const completedKeys = new Set(
        (completedInspections || []).map(b => `${b.chemical_id}-${b.location_id}`)
      )

      const pendingKeys = new Set(
        (pendingInspections || [])
          .filter((b: any) => b.inspection_requests?.status === 'pending' || b.inspection_requests?.status === 'scheduled')
          .map(b => `${b.chemical_id}-${b.location_id}`)
      )

      // Filter out chemicals that are either completed or currently being inspected
      const uninspectedBatches = (allStock || []).filter(stock => {
        const key = `${stock.chemical_id}-${stock.location_id}`
        return !completedKeys.has(key) && !pendingKeys.has(key)
      })

      setBatches(uninspectedBatches)
    } catch (err) {
      toast.error('Failed to fetch batches')
      console.error(err)
    }
  }

  const fetchInspections = async () => {
    try {
      console.log('[v0] fetchInspections called for user role:', user?.user_roles?.name)
      
      // Fetch both pending and completed inspections
      const [pendingRes, completedRes] = await Promise.all([
        fetch('/api/inspections/list', { cache: 'no-store' }),
        fetch('/api/inspections/completed', { cache: 'no-store' }),
      ])
      
      if (!pendingRes.ok || !completedRes.ok) {
        throw new Error('Failed to fetch inspections')
      }

      const pending = await pendingRes.json()
      const completed = await completedRes.json()
      
      console.log('[v0] Fetched pending:', pending?.length || 0, 'completed:', completed?.length || 0)
      
      // Fetch preparation rates for completed inspections
      const completedWithRates = await Promise.all(
        (completed || []).map(async (insp: any) => {
          try {
            const ratesRes = await supabase
              .from('preparation_rates')
              .select('*')
              .eq('inspection_id', insp.id)
            
            return {
              ...insp,
              preparation_rates: ratesRes.data || [],
            }
          } catch (err) {
            console.error('[v0] Error fetching rates for inspection', insp.id, err)
            return insp
          }
        })
      )

      // Combine and set all inspections
      const allInspections = [...(pending || []), ...completedWithRates]
      setInspections(allInspections)
      
      console.log('[v0] Total inspections loaded:', allInspections.length)
    } catch (err) {
      console.error('[v0] Failed to fetch inspections:', err)
      toast.error('Failed to load inspections')
    }
  }

  const handleToggleBatch = (batchId: string) => {
    setSelectedBatches(prev =>
      prev.includes(batchId) ? prev.filter(id => id !== batchId) : [...prev, batchId]
    )
  }

  const fetchPreparationRates = async (inspectionId: string) => {
    setLoadingRates(true)
    try {
      // Fetch chemicals from inspection_batches (including any existing preparation rates)
      const { data: batchData, error: batchError } = await supabase
        .from('inspection_batches')
        .select(`
          id,
          chemical_id,
          batch_number,
          expected_quantity,
          chemicals(id, name, measurement_unit),
          inspection_id
        `)
        .eq('inspection_id', inspectionId)
        .order('created_at', { ascending: false })
      
      if (batchError) throw batchError

      // Fetch any existing preparation rates for this inspection
      const { data: rateData, error: rateError } = await supabase
        .from('preparation_rates')
        .select('*')
        .eq('inspection_id', inspectionId)
      
      if (rateError) throw rateError

      // Merge batch data with existing rates
      const merged = (batchData || []).map((batch: any) => {
        const existingRate = (rateData || []).find((r: any) => r.batch_id === batch.id)
        return {
          ...batch,
          ...(existingRate || {}),
          chemical_id: batch.chemical_id,
          chemical_name: batch.chemicals?.name,
          measurement_unit: batch.chemicals?.measurement_unit,
        }
      })

      setPreparationRates(merged)
    } catch (err) {
      console.error('[v0] Failed to load preparation rates:', err)
      toast.error('Failed to load preparation rates')
    } finally {
      setLoadingRates(false)
    }
  }

  const handleOpenDialog = () => {
    // Don't pre-select all batches - let user choose
    setSelectedBatches([])
    setIsOpen(true)
  }

  const openPrepRateDialog = (inspection: any) => {
    setSelectedInspectionForRate(inspection)
    fetchPreparationRates(inspection.id)
    setPrepRateDialogOpen(true)
  }

  const handleConfirmDepartment = async (inspection: any, department: string) => {
    if (!user) return
    try {
      const response = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspectionId: inspection.id,
          userId: user.id,
          department,
          remarks: `${department} confirms physical inspection of batches in ${inspection.request_number}`,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to confirm')
      toast.success(`${department} inspection confirmed`)
      fetchInspections()
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm department inspection')
    }
  }

  const handleCreateInspection = async () => {
    if (selectedBatches.length === 0) { toast.error('Select at least one item'); return }
    if (!user) { toast.error('Please refresh and try again'); return }
    setIsLoading(true)
    try {
      const response = await fetch('/api/inspections/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          locationId: user.location_id || 1,
          notes: notes || null,
          selectedStockIds: selectedBatches,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || `Server error: ${response.status}`)
      toast.success(`Inspection ${result.request_number} started`)
      setIsOpen(false)
      setSelectedBatches([])
      setNotes('')
      fetchBatches()
      
      // Fetch immediately and also after a short delay to ensure data is fresh
      setTimeout(() => {
        console.log('[v0] Refreshing inspections list after creation')
        fetchInspections()
      }, 500)
    } catch (err: any) {
      toast.error(err.message || 'Could not start inspection request')
    } finally {
      setIsLoading(false)
    }
  }

  const statusConfig: Record<string, { label: string; dot: string; bg: string; text: string }> = {
    completed: { label: 'Completed', dot: 'bg-emerald-500', bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700' },
    pending:   { label: 'Pending',   dot: 'bg-amber-400',  bg: 'bg-amber-50 border-amber-200',   text: 'text-amber-700'   },
    rejected:  { label: 'Rejected',  dot: 'bg-red-500',    bg: 'bg-red-50 border-red-200',       text: 'text-red-700'     },
  }

  const getStatusCfg = (s: string) => statusConfig[s?.toLowerCase()] ?? statusConfig.pending

  // Count pending inspections for auto-approve
  const pendingInspections = inspections.filter((i: any) => i.status === 'pending' || i.status === 'scheduled')

  // Admin: Auto-approve all pending batch inspections
  const handleAutoApproveAll = async () => {
    if (!isAdmin) {
      toast.error('Only Admin can perform this action')
      return
    }

    if (!confirm('Are you sure you want to AUTO-APPROVE ALL pending batch inspections? This action cannot be undone.')) {
      return
    }

    try {
      setIsAutoApproving(true)
      const res = await fetch('/api/inspections/auto-approve-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminUserId: user?.id,
          adminNotes: 'Bulk auto-approval from Batch Inspection Request'
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Auto-approve failed')

      toast.success(`Successfully auto-approved all inspections! (${data.results.inspectionBatchesUpdated} batches updated)`)
      fetchInspections()
      fetchBatches()
    } catch (err: any) {
      toast.error(err.message || 'Failed to auto-approve inspections')
    } finally {
      setIsAutoApproving(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Batch Inspection</h2>
          <p className="text-sm text-muted-foreground mt-0.5">Multi-party joint inspection &amp; batch locking</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && pendingInspections.length > 0 && (
            <Button
              onClick={handleAutoApproveAll}
              disabled={isAutoApproving}
              size="sm"
              className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white flex-1 sm:flex-none"
            >
              {isAutoApproving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              {isAutoApproving ? 'Processing...' : `Auto-Approve (${pendingInspections.length})`}
            </Button>
          )}
          <Button
            onClick={fetchInspections}
            size="sm"
            variant="outline"
            className="gap-1.5 flex-1 sm:flex-none"
            title="Refresh inspection list"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            onClick={handleOpenDialog}
            size="sm"
            className="gap-1.5 bg-primary hover:bg-primary/90 flex-1 sm:flex-none"
          >
            <Plus className="h-3.5 w-3.5" />
            New Request
          </Button>
        </div>
      </div>

      {/* Inspection requests list */}
      {inspections.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
              <FileSearch className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              {user?.user_roles?.name?.toLowerCase().includes('research') ? (
                <>
                  <p className="text-sm font-medium text-foreground">No batches awaiting preparation rates</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Inspection team will send completed batches for rate entry</p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-foreground">No inspections yet</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Create your first inspection request to get started</p>
                </>
              )}
            </div>
            {!user?.user_roles?.name?.toLowerCase().includes('research') && (
              <Button size="sm" variant="outline" onClick={handleOpenDialog} className="gap-1.5 mt-1">
                <Plus className="h-3.5 w-3.5" />
                Create First Request
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as 'pending' | 'completed')} className="space-y-3">
          <TabsList className="w-full">
            <TabsTrigger value="pending" className="flex-1">
              Pending
            </TabsTrigger>
            <TabsTrigger value="completed" className="flex-1">
              Completed
            </TabsTrigger>
          </TabsList>

          {/* Pending Tab */}
          <TabsContent value="pending" className="space-y-3">
            {(() => {
              const filtered = inspections.filter((i: any) => i.status === 'pending' || i.status === 'scheduled')

              if (filtered.length === 0) {
                return (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <p className="text-muted-foreground">
                        No pending inspections
                      </p>
                    </CardContent>
                  </Card>
                )
              }

              return filtered.map(inspection => {
            const cfg = getStatusCfg(inspection.status)
            const isMyTurn =
              inspection.status === 'pending' &&
              inspection.next_actor &&
              (inspection.next_actor.id === user?.id ||
                inspection.next_actor.role === user?.user_roles?.name)
            const canSeeRates =
              user?.user_roles?.name === 'Research Staff' ||
              user?.user_roles?.name === 'Head Office Central Stores Keeper' ||
              user?.user_roles?.name === 'Admin'

            return (
              <Card
                key={inspection.id}
                className={cn(
                  'border transition-shadow',
                  isMyTurn && 'ring-1 ring-primary/40 shadow-sm'
                )}
              >
                <CardContent className="p-0">
                  {/* Top row */}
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
                            {new Date(inspection.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn('text-xs border px-2 py-0.5', cfg.bg, cfg.text)}
                      >
                        {cfg.label}
                      </Badge>
                      {isMyTurn && (
                        <Button
                          size="sm"
                          className="h-7 text-xs gap-1 bg-primary hover:bg-primary/90"
                          onClick={() => window.location.href = `/inspection/${inspection.id}`}
                        >
                          Begin
                          <ArrowRight className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Batch chips */}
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
                              {batch.expected_quantity} {batch.chemicals?.measurement_unit ?? ''}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Department confirmations - who has done their part */}
                  {inspection.confirmed_departments && (inspection.confirmed_departments.length > 0 || inspection.rejected_departments?.length > 0 || inspection.pending_departments?.length > 0) && (
                    <div className="px-4 pb-3 border-t pt-3">
                      <p className="text-xs font-semibold text-muted-foreground mb-2">Department Confirmations:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {inspection.confirmed_departments?.map((dept: string) => (
                          <Badge
                            key={`confirmed-${dept}`}
                            variant="outline"
                            className="bg-green-50 text-green-700 border-green-200 text-xs flex items-center gap-1"
                          >
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {dept} ✓
                          </Badge>
                        ))}
                        {inspection.rejected_departments?.map((dept: string) => (
                          <Badge
                            key={`rejected-${dept}`}
                            variant="outline"
                            className="bg-red-50 text-red-700 border-red-200 text-xs flex items-center gap-1"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {dept} ✗
                          </Badge>
                        ))}
                        {inspection.pending_departments?.map((dept: string) => (
                          <Badge
                            key={`pending-${dept}`}
                            variant="outline"
                            className="bg-amber-50 text-amber-700 border-amber-200 text-xs flex items-center gap-1"
                          >
                            <Circle className="h-2.5 w-2.5" />
                            {dept}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Pending workflow actor */}
                  {inspection.status === 'pending' && inspection.next_actor && (
                    <div className="mx-4 mb-3 rounded-lg border border-purple-200 bg-purple-50 p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-800">
                        <User className="h-3 w-3" />
                        {inspection.next_actor.role === 'Inspection Team'
                          ? 'Awaiting inspection team confirmation'
                          : `Awaiting: ${inspection.next_actor.name} (${inspection.next_actor.role})`
                        }
                      </div>

                      {/* Department chips */}
                      {(inspection.next_actor.departments_pending?.length > 0 || inspection.confirmed_departments?.length > 0) && (
                        <div className="flex flex-wrap gap-1">
                          {inspection.confirmed_departments?.map((dept: string) => (
                            <span key={dept} className="inline-flex items-center gap-1 text-xs bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {dept}
                            </span>
                          ))}
                          {inspection.next_actor.departments_pending?.map((dept: string) => (
                            <span key={dept} className="inline-flex items-center gap-1 text-xs bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full">
                              <Circle className="h-2.5 w-2.5" />
                              {dept}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Contact links */}
                      <div className="flex flex-wrap gap-3">
                        {inspection.next_actor.phone && (
                          <a href={`tel:${inspection.next_actor.phone}`} className="flex items-center gap-1 text-xs text-primary hover:underline">
                            <Phone className="h-3 w-3" />
                            {inspection.next_actor.phone}
                          </a>
                        )}
                        {inspection.next_actor.email && (
                          <a href={`mailto:${inspection.next_actor.email}`} className="flex items-center gap-1 text-xs text-primary hover:underline">
                            <Mail className="h-3 w-3" />
                            {inspection.next_actor.email}
                          </a>
                        )}
                      </div>

                      {/* My department confirm button */}
                      {inspection.next_actor.role === 'Inspection Team' &&
                        inspection.next_actor.departments_pending?.includes(user?.user_roles?.name) && (
                        <Button
                          size="sm"
                          className="h-7 text-xs gap-1 bg-primary hover:bg-primary/90 mt-1"
                          onClick={() => handleConfirmDepartment(inspection, user?.user_roles?.name)}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Confirm {user?.user_roles?.name}
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Preparation rates section - More prominent for research staff on completed batches */}
                  {canSeeRates && (
                    <div className={cn(
                      'px-4 pb-4 pt-3 border-t',
                      user?.user_roles?.name?.toLowerCase().includes('research') && inspection.status === 'completed' && 'bg-blue-50 -mx-4 px-4 border-t border-b border-blue-100'
                    )}>
                      <button
                        className={cn(
                          'flex items-center gap-1.5 font-medium transition-colors w-full justify-between',
                          user?.user_roles?.name?.toLowerCase().includes('research') && inspection.status === 'completed'
                            ? 'text-blue-700 hover:text-blue-800 text-sm'
                            : 'text-xs text-primary hover:text-primary/80'
                        )}
                        onClick={() => openPrepRateDialog(inspection)}
                      >
                        <div className="flex items-center gap-1.5">
                          <FlaskConical className="h-4 w-4" />
                          Research Preparation Rates
                        </div>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      {user?.user_roles?.name?.toLowerCase().includes('research') && inspection.status === 'completed' && (
                        <p className="text-xs text-blue-600 mt-1">✓ Ready for rate entry</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
            })
          })()}
          </TabsContent>

          {/* Completed Tab */}
          <TabsContent value="completed" className="space-y-3">
            {(() => {
              const filtered = inspections.filter((i: any) => i.status === 'completed')

              if (filtered.length === 0) {
                return (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <p className="text-muted-foreground">
                        No completed inspections
                      </p>
                    </CardContent>
                  </Card>
                )
              }

              return filtered.map(inspection => {
                const cfg = getStatusCfg(inspection.status)
                const isMyTurn =
                  inspection.status === 'pending' &&
                  inspection.next_actor &&
                  (inspection.next_actor.id === user?.id ||
                    inspection.next_actor.role === user?.user_roles?.name)
                const canSeeRates =
                  user?.user_roles?.name === 'Research Staff' ||
                  user?.user_roles?.name === 'Head Office Central Stores Keeper' ||
                  user?.user_roles?.name === 'Admin'

                return (
                  <Card
                    key={inspection.id}
                    className={cn(
                      'border transition-shadow',
                      isMyTurn && 'ring-1 ring-primary/40 shadow-sm'
                    )}
                  >
                    <CardContent className="p-0">
                      {/* Top row */}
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
                                {new Date(inspection.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn('text-xs border px-2 py-0.5', cfg.bg, cfg.text)}
                          >
                            {cfg.label}
                          </Badge>
                        </div>
                      </div>

                      {/* Batch chips */}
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

                      {/* Preparation Rates for Completed Inspections */}
                      {inspection.preparation_rates && inspection.preparation_rates.length > 0 && (
                        <div className="px-4 pb-3 border-t pt-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground">Preparation Rates:</p>
                          <div className="space-y-2">
                            {inspection.preparation_rates.map((rate: any, idx: number) => (
                              <div
                                key={rate.id || idx}
                                className="rounded-lg border border-blue-200 bg-blue-50 p-2.5 space-y-1.5 text-xs"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-blue-900">
                                    Batch: {rate.batch_number}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      'text-xs',
                                      rate.status === 'completed'
                                        ? 'bg-green-50 text-green-700 border-green-200'
                                        : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                                    )}
                                  >
                                    {rate.status || 'Pending'}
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
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Department confirmations */}
                      {inspection.confirmed_departments && (inspection.confirmed_departments.length > 0 || inspection.rejected_departments?.length > 0 || inspection.pending_departments?.length > 0) && (
                        <div className="px-4 pb-3 border-t pt-3">
                          <p className="text-xs font-semibold text-muted-foreground mb-2">Department Confirmations:</p>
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
                            {inspection.pending_departments?.map((dept: string) => (
                              <Badge
                                key={`pending-${dept}`}
                                variant="outline"
                                className="bg-amber-50 text-amber-700 border-amber-200 text-xs flex items-center gap-1"
                              >
                                <Circle className="h-2.5 w-2.5" />
                                {dept}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })
            })()}
          </TabsContent>
        </Tabs>

        {/* ── Create Inspection Dialog ── */}
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-primary" />
              Create Inspection Request
            </DialogTitle>
          </DialogHeader>

          {/* Smart pick notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-purple-200 bg-purple-50 p-3">
            <AlertTriangle className="h-4 w-4 text-purple-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-medium text-purple-900">Per-Chemical Inspection Required</p>
              <p className="text-xs text-purple-800 leading-relaxed">
                Select individual chemicals for inspection. Already-inspected chemicals are hidden from this list. If a batch contains multiple chemicals, each must be inspected separately. Single-chemical batches can proceed as normal.
              </p>
            </div>
          </div>

          {batches.length === 0 ? (
            <div className="flex flex-col items-center py-10 gap-2 text-center">
              <Package className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">No batches available</p>
              <p className="text-xs text-muted-foreground">All current stock has already been inspected</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Batch list */}
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {batches.map(batch => {
                  const isSelected = selectedBatches.includes(batch.id)
                  return (
                    <button
                      key={batch.id}
                      type="button"
                      onClick={() => handleToggleBatch(batch.id)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all',
                        isSelected
                          ? 'border-primary/40 bg-primary/5 ring-1 ring-primary/20'
                          : 'border-border hover:border-border/80 hover:bg-muted/30'
                      )}
                    >
                      <div className={cn(
                        'w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors',
                        isSelected ? 'bg-primary border-primary' : 'border-border bg-background'
                      )}>
                        {isSelected && <CheckCircle2 className="h-3 w-3 text-primary-foreground" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {batch.chemicals?.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-muted-foreground">
                            {batch.current_stock} {batch.chemicals?.measurement_unit}
                          </span>
                          <span className="text-muted-foreground/40">·</span>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-2.5 w-2.5" />
                            {batch.qcc_locations?.name}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <Lock className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Notes (optional)
                </Label>
                <Textarea
                  id="notes"
                  placeholder="Any special instructions or observations..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="resize-none text-sm"
                  rows={2}
                />
              </div>

              {/* Selection summary */}
              <div className={cn(
                'flex items-center justify-between rounded-lg px-3 py-2.5 transition-colors',
                selectedBatches.length > 0 ? 'bg-primary/5 border border-primary/20' : 'bg-muted/50 border border-transparent'
              )}>
                <span className="text-sm font-medium text-foreground">
                  {selectedBatches.length > 0
                    ? `${selectedBatches.length} item${selectedBatches.length !== 1 ? 's' : ''} selected`
                    : 'Select items above to proceed'
                  }
                </span>
                {selectedBatches.length > 0 && (
                  <div className="flex items-center gap-1 text-xs text-primary font-medium">
                    <Lock className="h-3 w-3" />
                    Will be locked
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreateInspection}
              disabled={selectedBatches.length === 0 || isLoading}
              className="gap-2 bg-primary hover:bg-primary/90"
            >
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isLoading ? 'Starting...' : 'Start Inspection'}
            </Button>
          </DialogFooter>
        </DialogContent>
        </Dialog>

        {/* ── Preparation Rates View Dialog ── */}
        <Dialog open={prepRateDialogOpen} onOpenChange={setPrepRateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="h-4 w-4 text-primary" />
              Preparation Rates
              {selectedInspectionForRate?.request_number && (
                <Badge variant="outline" className="text-xs font-mono">
                  {selectedInspectionForRate.request_number}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          {loadingRates ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : preparationRates.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-3 text-center">
              <FlaskConical className="h-8 w-8 text-muted-foreground/40" />
              <div>
                <p className="text-sm font-medium">No rates submitted yet</p>
                {user?.user_roles?.name?.toLowerCase().includes('research') ? (
                  <div className="text-xs text-muted-foreground mt-1 space-y-1">
                    <p>Inspection is complete! You can now submit preparation rates.</p>
                    <p className="text-xs text-primary font-medium">Go to your Research Lab dashboard to enter:</p>
                    <ul className="text-xs mt-2 space-y-0.5 inline-block text-left">
                      <li>• Dilution ratios</li>
                      <li>• Concentration levels</li>
                      <li>• Application methods</li>
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">
                    Research Staff must submit preparation rates from their dashboard.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {preparationRates.map((rate: any) => {
                const isConfirmed = rate.storekeeper_confirmation
                return (
                  <div
                    key={rate.id}
                    className={cn(
                      'rounded-xl border p-4 space-y-3',
                      isConfirmed ? 'border-emerald-200 bg-emerald-50/60' : 'border-purple-200 bg-purple-50/50'
                    )}
                  >
                    {/* Rate header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {rate.chemicals?.name || rate.chemical_name || 'Unknown Chemical'}
                        </p>
                        {rate.batch_number && (
                          <p className="text-xs text-muted-foreground font-mono mt-0.5">
                            Batch: {rate.batch_number}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs flex-shrink-0',
                          isConfirmed
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border-amber-200'
                        )}
                      >
                        {isConfirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                    </div>

                    {/* Rate data grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { label: 'Prep Rate', value: rate.preparation_rate ? `${rate.preparation_rate} ${rate.rate_unit ?? ''}` : 'N/A' },
                        { label: 'Concentration', value: rate.concentration_percentage ? `${rate.concentration_percentage}%` : 'N/A' },
                        { label: 'Dilution Ratio', value: rate.dilution_ratio || 'N/A' },
                        { label: 'Vol/Hectare', value: rate.recommended_volume_per_hectare ? `${rate.recommended_volume_per_hectare} L` : 'N/A' },
                      ].map(item => (
                        <div key={item.label} className="bg-background/80 rounded-lg border border-border/60 px-3 py-2">
                          <p className="text-xs text-muted-foreground">{item.label}</p>
                          <p className="text-sm font-semibold text-foreground mt-0.5">{item.value}</p>
                        </div>
                      ))}
                    </div>

                    {rate.application_method && (
                      <div className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Method:</span> {rate.application_method}
                      </div>
                    )}

                    {rate.research_notes && (
                      <div className="rounded-lg bg-background/80 border border-border/60 px-3 py-2 text-xs text-foreground">
                        <p className="text-xs font-medium text-muted-foreground mb-1">Research Notes</p>
                        {rate.research_notes}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
                      <span>Submitted by: {rate.research_staff_name || 'Research Staff'}</span>
                      {rate.consultation_date && (
                        <span>{new Date(rate.consultation_date).toLocaleDateString('en-GB')}</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPrepRateDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
        </Dialog>
        </>
      )
    }
  }
