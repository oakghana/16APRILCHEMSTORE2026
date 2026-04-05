'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  CheckCircle2, AlertTriangle, Loader2, ClipboardList, FileText,
  FlaskConical, Calculator, Star, Calendar, Package, User, ThumbsUp, ThumbsDown,
  Circle, XCircle, Archive, Zap
} from 'lucide-react'
import { PreparationRateExecutiveReport } from './preparation-rate-executive-report'
import { CompletedInspectionsList } from './completed-inspections-list'
import { AdminBatchApprovalTab } from './admin-batch-approval-tab'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

interface BatchInspection {
  id: string
  batch_number: string
  chemical_id: number
  quantity_expected: number
  inspection_status: 'Pending' | 'In Progress' | 'Completed' | 'Rejected'
  quality_rating: number | null
  remarks: string | null
  inspected_by: number | null
  inspected_at: string | null
  created_at: string
  chemical_name?: string
  supplier_name?: string
  quantity_received?: number
  receipt_date?: string
  expiry_date?: string
}

const RATING_OPTIONS = [
  { value: '5', label: 'Excellent', color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  { value: '4', label: 'Good',      color: 'text-blue-600',    bg: 'bg-blue-50 border-blue-200'       },
  { value: '3', label: 'Fair',      color: 'text-amber-600',   bg: 'bg-amber-50 border-amber-200'     },
  { value: '2', label: 'Poor',      color: 'text-orange-600',  bg: 'bg-orange-50 border-orange-200'   },
  { value: '1', label: 'Damaged',   color: 'text-red-600',     bg: 'bg-red-50 border-red-200'         },
]

function StatusDot({ status }: { status: string }) {
  const map: Record<string, string> = {
    Pending:     'bg-amber-400',
    'In Progress': 'bg-blue-500',
    Completed:   'bg-emerald-500',
    Rejected:    'bg-red-500',
  }
  return <span className={cn('inline-block w-2 h-2 rounded-full flex-shrink-0', map[status] ?? 'bg-slate-400')} />
}

function QualityStars({ rating }: { rating: number | null }) {
  if (!rating) return <span className="text-xs text-muted-foreground">—</span>
  const opt = RATING_OPTIONS.find(o => o.value === String(rating))
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md border', opt?.bg, opt?.color)}>
      <Star className="h-3 w-3" />
      {rating}/5 · {opt?.label}
    </span>
  )
}

export function BatchInspectionWorkflow() {
  const supabase = createClient()
  const [batches, setBatches] = useState<BatchInspection[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedBatch, setSelectedBatch] = useState<BatchInspection | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [formData, setFormData] = useState({ quality_rating: 5, remarks: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeMainTab, setActiveMainTab] = useState('inspections')
  const [isAutoApproving, setIsAutoApproving] = useState(false)

  const isHOCentralSK  = user?.user_roles?.name === 'Head Office Central Stores Keeper'
  const isAdmin        = user?.user_roles?.name === 'Admin'
  const isHOExecutive  = user?.user_roles?.name === 'Head Office Executive'
  const canViewExecutiveReports = isHOExecutive || isHOCentralSK || isAdmin

  useEffect(() => { fetchUser(); fetchBatches() }, [])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch {}
  }

  const fetchBatches = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`*, chemicals(name), chemical_receipts(number_of_units, receipt_date, expiry_date, suppliers(name))`)
        .is('inspection_status', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      setBatches((data || []).map((b: any) => ({
        ...b,
        chemical_name:      b.chemicals?.name || `Chemical #${b.chemical_id}`,
        supplier_name:      b.chemical_receipts?.[0]?.suppliers?.name || 'Unknown Supplier',
        quantity_received:  b.chemical_receipts?.[0]?.number_of_units || b.quantity_expected,
        receipt_date:       b.chemical_receipts?.[0]?.receipt_date,
        expiry_date:        b.chemical_receipts?.[0]?.expiry_date,
      })))
    } catch {
      toast.error('Failed to load batch inspections')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmitInspection = async () => {
    if (!selectedBatch) return
    try {
      setIsSubmitting(true)
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: formData.quality_rating,
          remarks: formData.remarks,
          inspected_by: user?.id,
          inspected_at: new Date().toISOString(),
        })
        .eq('id', selectedBatch.id)
      if (error) throw error
      toast.success('Inspection completed successfully')
      setIsDialogOpen(false)
      setFormData({ quality_rating: 5, remarks: '' })
      setSelectedBatch(null)
      fetchBatches()
    } catch {
      toast.error('Failed to save inspection')
    } finally {
      setIsSubmitting(false)
    }
  }

  const openInspection = (batch: BatchInspection) => {
    setSelectedBatch(batch)
    setFormData({ quality_rating: 5, remarks: '' })
    setIsDialogOpen(true)
  }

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
          adminNotes: 'Bulk auto-approval from Batch Inspection Workflow'
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Auto-approve failed')

      toast.success(`Successfully auto-approved all inspections! (${data.results.inspectionBatchesUpdated} batches updated)`)
      fetchBatches()
    } catch (err: any) {
      toast.error(err.message || 'Failed to auto-approve inspections')
    } finally {
      setIsAutoApproving(false)
    }
  }

  const pending    = batches.filter(b => b.inspection_status === 'Pending' || !b.inspection_status)
  const inProgress = batches.filter(b => b.inspection_status === 'In Progress')
  const completed  = batches.filter(b => b.inspection_status === 'Completed')

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Batch Inspection Workflow</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Multi-department quality assurance &amp; Research Department consultation
          </p>
        </div>

        {/* Admin: Auto-approve all button */}
        {isAdmin && pending.length > 0 && (
          <Button
            onClick={handleAutoApproveAll}
            disabled={isAutoApproving}
            className="gap-2 bg-amber-600 hover:bg-amber-700 text-white w-full sm:w-auto"
          >
            {isAutoApproving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            {isAutoApproving ? 'Processing...' : `Auto-Approve All (${pending.length})`}
          </Button>
        )}
      </div>

      {/* Main tabs */}
      <Tabs value={activeMainTab} onValueChange={setActiveMainTab}>
        <TabsList className="h-auto sm:h-9 bg-muted/50 border border-border flex-wrap w-full">
          <TabsTrigger value="inspections" className="text-xs gap-1.5 flex-1 sm:flex-none">
            <ClipboardList className="h-3.5 w-3.5 hidden sm:block" />
            <span className="truncate">Inspections</span>
          </TabsTrigger>
          <TabsTrigger value="completed-archive" className="text-xs gap-1.5 flex-1 sm:flex-none">
            <Archive className="h-3.5 w-3.5 hidden sm:block" />
            <span className="truncate">Archive</span>
          </TabsTrigger>
          {(isHOCentralSK || isAdmin) && (
            <TabsTrigger value="confirm-rates" className="text-xs gap-1.5 flex-1 sm:flex-none">
              <Calculator className="h-3.5 w-3.5 hidden sm:block" />
              <span className="truncate">Rates</span>
            </TabsTrigger>
          )}
          {canViewExecutiveReports && (
            <TabsTrigger value="executive-reports" className="text-xs gap-1.5 flex-1 sm:flex-none">
              <FileText className="h-3.5 w-3.5 hidden sm:block" />
              <span className="truncate">Reports</span>
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="admin-approval" className="text-xs gap-1.5 flex-1 sm:flex-none">
              <ThumbsUp className="h-3.5 w-3.5 hidden sm:block" />
              <span className="truncate">Approvals</span>
            </TabsTrigger>
          )}
        </TabsList>

        {/* ── Batch Inspections tab ── */}
        <TabsContent value="inspections" className="mt-4">
          <Tabs defaultValue="pending">
            <TabsList className="h-8 bg-transparent border-b border-border rounded-none w-full justify-start gap-0 p-0">
              {[
                { value: 'pending',    label: 'Pending',     count: pending.length,    dot: 'bg-amber-400'   },
                { value: 'inprogress', label: 'In Progress', count: inProgress.length, dot: 'bg-blue-500'    },
                { value: 'completed',  label: 'Completed',   count: completed.length,  dot: 'bg-emerald-500' },
              ].map(tab => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent h-8 px-4 text-xs gap-2"
                >
                  <span className={cn('w-1.5 h-1.5 rounded-full', tab.dot)} />
                  {tab.label}
                  <Badge variant="secondary" className="h-4 min-w-4 px-1 text-xs rounded-full">
                    {tab.count}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>

            {/* Pending tab */}
            <TabsContent value="pending" className="mt-4 space-y-3">
              {pending.length === 0 ? (
                <EmptyState icon={ClipboardList} message="No pending inspections" sub="All batches are up to date" />
              ) : pending.map(batch => (
                <BatchCard
                  key={batch.id}
                  batch={batch}
                  action={
                    <Button
                      size="sm"
                      className="gap-1.5 bg-primary hover:bg-primary/90 text-xs"
                      onClick={() => openInspection(batch)}
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      Inspect
                    </Button>
                  }
                />
              ))}
            </TabsContent>

            {/* In Progress tab */}
            <TabsContent value="inprogress" className="mt-4 space-y-3">
              {inProgress.length === 0 ? (
                <EmptyState icon={Loader2} message="No inspections in progress" />
              ) : inProgress.map(batch => (
                <BatchCard key={batch.id} batch={batch} />
              ))}
            </TabsContent>

            {/* Completed tab */}
            <TabsContent value="completed" className="mt-4 space-y-3">
              {completed.length === 0 ? (
                <EmptyState icon={CheckCircle2} message="No completed inspections" />
              ) : completed.map(batch => (
                <Card key={batch.id} className="border transition-shadow hover:shadow-md cursor-pointer overflow-hidden">
                  <CardContent className="p-0">
                    <div className="flex flex-col divide-y">
                      {/* Header with chemical name and status */}
                      <div className="p-4 bg-gradient-to-r from-emerald-50 to-transparent">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <StatusDot status="Completed" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-foreground">{batch.chemical_name}</p>
                              <p className="text-xs text-muted-foreground font-mono mt-0.5">Batch #{batch.batch_number}</p>
                            </div>
                          </div>
                          <Badge className="bg-emerald-600 text-white">Completed</Badge>
                        </div>
                      </div>

                      {/* Details grid */}
                      <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Chemical</p>
                          <p className="text-sm font-semibold text-foreground">{batch.chemical_name}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quantity</p>
                          <p className="text-sm font-semibold text-foreground">{batch.quantity_expected} units</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Supplier</p>
                          <p className="text-sm font-semibold text-foreground truncate">{batch.supplier_name}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Inspection Date</p>
                          <p className="text-sm font-semibold text-foreground">
                            {batch.inspected_at ? new Date(batch.inspected_at).toLocaleDateString('en-GB') : '—'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Receipt Date</p>
                          <p className="text-sm font-semibold text-foreground">
                            {batch.receipt_date ? new Date(batch.receipt_date).toLocaleDateString('en-GB') : '—'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Expiry Date</p>
                          <p className="text-sm font-semibold text-foreground">
                            {batch.expiry_date ? new Date(batch.expiry_date).toLocaleDateString('en-GB') : '—'}
                          </p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quality Rating</p>
                          <div className="mt-2">
                            <QualityStars rating={batch.quality_rating} />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Inspection Time</p>
                          <p className="text-sm font-semibold text-foreground">
                            {batch.inspected_at ? new Date(batch.inspected_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—'}
                          </p>
                        </div>
                      </div>

                      {/* Remarks section if present */}
                      {batch.remarks && (
                        <div className="p-4 bg-muted/30">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Inspection Remarks</p>
                          <p className="text-sm text-foreground italic">{batch.remarks}</p>
                        </div>
                      )}

                      {/* Inspector info */}
                      <div className="p-4 bg-slate-50 text-xs text-muted-foreground">
                        <p>Inspected by: <span className="font-medium text-foreground">User #{batch.inspected_by || '—'}</span></p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        </TabsContent>

        {/* ── Completed Archive tab ── */}
        <TabsContent value="completed-archive" className="mt-4">
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Completed Inspection Archive</h3>
              <p className="text-xs text-muted-foreground mt-1">
                View all completed batch inspections with detailed information including chemical details, quantities, supplier information, inspection timestamps, and staff preparation details.
              </p>
            </div>
            <CompletedInspectionsList />
          </div>
        </TabsContent>

        {/* ── Preparation Rates tab ── */}
        {(isHOCentralSK || isAdmin) && (
          <TabsContent value="confirm-rates" className="mt-4">
            <ConfirmPreparationRates user={user} />
          </TabsContent>
        )}

        {/* ── Executive Reports tab ── */}
        {canViewExecutiveReports && (
          <TabsContent value="executive-reports" className="mt-4">
            <PreparationRateExecutiveReport user={user} />
          </TabsContent>
        )}

        {/* ── Admin Batch Approval tab ── */}
        {isAdmin && (
          <TabsContent value="admin-approval" className="mt-4">
            <AdminBatchApprovalTab />
          </TabsContent>
        )}
      </Tabs>

      {/* ── Inspection Dialog ── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="h-4 w-4 text-primary" />
              Inspect Batch
            </DialogTitle>
          </DialogHeader>

          {selectedBatch && (
            <div className="space-y-5">
              {/* Batch summary */}
              <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-foreground">{selectedBatch.chemical_name}</p>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">#{selectedBatch.batch_number}</p>
                  </div>
                  <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">Pending</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {[
                    { label: 'Supplier',      value: selectedBatch.supplier_name },
                    { label: 'Qty Received',  value: `${selectedBatch.quantity_received ?? '—'} units` },
                    { label: 'Receipt Date',  value: selectedBatch.receipt_date ? new Date(selectedBatch.receipt_date).toLocaleDateString('en-GB') : '—' },
                    { label: 'Expiry Date',   value: selectedBatch.expiry_date  ? new Date(selectedBatch.expiry_date).toLocaleDateString('en-GB')  : '—' },
                  ].map(item => (
                    <div key={item.label}>
                      <p className="text-muted-foreground">{item.label}</p>
                      <p className="font-medium text-foreground mt-0.5">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quality rating */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Quality Rating
                </Label>
                <div className="grid grid-cols-5 gap-2">
                  {RATING_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, quality_rating: parseInt(opt.value) }))}
                      className={cn(
                        'flex flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-medium transition-all',
                        formData.quality_rating === parseInt(opt.value)
                          ? cn(opt.bg, opt.color, 'ring-2 ring-offset-1 ring-primary/30')
                          : 'border-border hover:border-border/80 hover:bg-muted/40 text-muted-foreground'
                      )}
                    >
                      <span className="text-base font-bold">{opt.value}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Remarks */}
              <div className="space-y-1.5">
                <Label htmlFor="remarks" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Inspection Remarks
                </Label>
                <Textarea
                  id="remarks"
                  placeholder="Document any observations, issues, or notable findings..."
                  value={formData.remarks}
                  onChange={e => setFormData(prev => ({ ...prev, remarks: e.target.value }))}
                  rows={3}
                  className="resize-none text-sm"
                />
              </div>

              {/* Submit */}
              <Button
                onClick={handleSubmitInspection}
                disabled={isSubmitting}
                className="w-full gap-2 bg-primary hover:bg-primary/90"
              >
                {isSubmitting
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving...</>
                  : <><CheckCircle2 className="h-4 w-4" /> Complete Inspection</>
                }
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ── BatchCard ── */
function BatchCard({
  batch,
  action,
  showRating = false,
}: {
  batch: BatchInspection
  action?: React.ReactNode
  showRating?: boolean
}) {
  return (
    <Card className="border transition-shadow hover:shadow-sm card-interactive">
      <CardContent className="p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-2 sm:gap-3 min-w-0 flex-1">
            <StatusDot status={batch.inspection_status ?? 'Pending'} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">{batch.chemical_name}</p>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">#{batch.batch_number}</p>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <User className="h-3 w-3 flex-shrink-0" />
                  <span className="truncate max-w-[80px] sm:max-w-none">{batch.supplier_name}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Package className="h-3 w-3 flex-shrink-0" />
                  {batch.quantity_received ?? batch.quantity_expected} units
                </span>
                {batch.receipt_date && (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3 flex-shrink-0" />
                    {new Date(batch.receipt_date).toLocaleDateString('en-GB')}
                  </span>
                )}
              </div>
              {showRating && batch.quality_rating && (
                <div className="mt-2">
                  <QualityStars rating={batch.quality_rating} />
                </div>
              )}
              {showRating && batch.remarks && (
                <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 italic">"{batch.remarks}"</p>
              )}
            </div>
          </div>
          {action && <div className="flex-shrink-0 w-full sm:w-auto">{action}</div>}
        </div>
      </CardContent>
    </Card>
  )
}

/* ── EmptyState ── */
function EmptyState({ icon: Icon, message, sub }: { icon: any; message: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center py-12 gap-2 text-center">
      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
        <Icon className="h-5 w-5 text-muted-foreground/60" />
      </div>
      <p className="text-sm font-medium text-foreground">{message}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

/* ── ConfirmPreparationRates (HO Central SK) ── */
function ConfirmPreparationRates({ user }: { user: any }) {
  const supabase = createClient()
  const [pendingRates, setPendingRates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState<number | null>(null)

  useEffect(() => { loadPendingRates() }, [])

  const loadPendingRates = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('preparation_rates_executive_report')
        .select('*')
        .eq('storekeeper_confirmation', false)
        .order('created_at', { ascending: false })
      if (error) throw error
      setPendingRates(data || [])
    } catch {
      toast.error('Failed to load pending rates')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = async (rateId: number, approved: boolean) => {
    setConfirming(rateId)
    try {
      const { error } = await supabase
        .from('preparation_rates')
        .update({
          storekeeper_confirmation: approved,
          confirmed_at: new Date().toISOString(),
          status: approved ? 'confirmed' : 'rejected',
        })
        .eq('id', rateId)
      if (error) throw error
      toast.success(approved ? 'Rate confirmed' : 'Rate rejected')
      loadPendingRates()
    } catch {
      toast.error('Failed to update confirmation')
    } finally {
      setConfirming(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(2)].map((_, i) => (
          <div key={i} className="h-36 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Confirm Preparation Rates</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Review and approve rates submitted by Research Staff
        </p>
      </div>

      {pendingRates.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          message="All rates confirmed"
          sub="No pending preparation rates to review"
        />
      ) : (
        <div className="space-y-3">
          {pendingRates.map(rate => (
            <Card key={rate.id} className="border-purple-200 bg-purple-50/40">
              <CardContent className="p-4 space-y-4">
                {/* Rate header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{rate.chemical_name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {rate.batch_number && (
                        <span className="text-xs text-muted-foreground font-mono">Batch: {rate.batch_number}</span>
                      )}
                      {rate.inspection_request_number && (
                        <span className="text-xs text-muted-foreground font-mono">· Insp: {rate.inspection_request_number}</span>
                      )}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs bg-purple-100 text-purple-800 border-purple-200 flex-shrink-0">
                    Pending Review
                  </Badge>
                </div>

                {/* Rate metrics */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Prep Rate',      value: `${rate.preparation_rate} ${rate.rate_unit ?? ''}` },
                    { label: 'Concentration',  value: rate.concentration_percentage ? `${rate.concentration_percentage}%` : 'N/A' },
                    { label: 'Dilution',       value: rate.dilution_ratio || 'N/A' },
                  ].map(item => (
                    <div key={item.label} className="rounded-lg border border-border/60 bg-background/80 px-3 py-2">
                      <p className="text-xs text-muted-foreground">{item.label}</p>
                      <p className="text-sm font-semibold text-foreground mt-0.5">{item.value}</p>
                    </div>
                  ))}
                </div>

                {/* Submitted by */}
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="h-3 w-3" />
                  Submitted by: <span className="font-medium text-foreground">{rate.research_staff_name}</span>
                </div>

                {/* Research notes */}
                {rate.research_notes && (
                  <div className="rounded-lg border border-border/60 bg-background/80 px-3 py-2 text-xs text-foreground">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Research Notes</p>
                    {rate.research_notes}
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                  <Button
                    size="sm"
                    className="flex-1 gap-1.5 bg-primary hover:bg-primary/90 text-xs"
                    onClick={() => handleConfirm(rate.id, true)}
                    disabled={confirming === rate.id}
                  >
                    {confirming === rate.id
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <ThumbsUp className="h-3.5 w-3.5" />
                    }
                    Confirm Rate
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1.5 border-purple-200 text-purple-700 hover:bg-purple-50 text-xs"
                    onClick={() => handleConfirm(rate.id, false)}
                    disabled={confirming === rate.id}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Reject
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
