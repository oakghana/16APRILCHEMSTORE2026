'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui/tabs'
import {
  FlaskConical,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ClipboardList,
  FileSearch,
  Info,
  Beaker,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface PrepRate {
  id?: number
  inspection_id: string
  chemical_id: number
  batch_number: string
  preparation_rate: number
  rate_unit: string
  dilution_ratio: string
  concentration_percentage: number
  application_method: string
  research_notes: string
  status: string
}

interface InspectionItem {
  id: string
  request_number: string
  status: string
  created_at: string
  notes?: string
  inspection_batches?: any[]
  prep_rates?: PrepRate[]
  confirmed_departments?: string[]
}

export function ResearchStaffBatchView() {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<InspectionItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('pending')

  // Rate submission dialog state
  const [rateDialogOpen, setRateDialogOpen] = useState(false)
  const [selectedInspection, setSelectedInspection] = useState<InspectionItem | null>(null)
  const [selectedBatch, setSelectedBatch] = useState<any>(null) // The specific batch/chemical to submit rate for
  const [submitting, setSubmitting] = useState(false)
  const [rateForm, setRateForm] = useState({
    preparation_rate: '',
    rate_unit: 'ml/L',
    dilution_ratio: '',
    concentration_percentage: '',
    application_method: '',
    research_notes: '',
  })

  // Confirmation dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirmRemarks, setConfirmRemarks] = useState('')
  const [confirming, setConfirming] = useState(false)

  // Preparation guide display state
  const [guideDialogOpen, setGuideDialogOpen] = useState(false)
  const [guideLoading, setGuideLoading] = useState(false)
  const [guideBatch, setGuideBatch] = useState<any>(null)
  const [guideData, setGuideData] = useState<any>(null)

  useEffect(() => {
    const stored = localStorage.getItem('qcc_user')
    if (stored) {
      try { setUser(JSON.parse(stored)) } catch {}
    }
  }, [])

  useEffect(() => {
    if (user) fetchInspections()
  }, [user])

  // Refresh data when rate dialog closes
  useEffect(() => {
    if (!rateDialogOpen && selectedInspection) {
      // Delay slightly to ensure state is fully updated
      const timer = setTimeout(() => {
        fetchInspections()
      }, 300)
      return () => clearTimeout(timer)
    }
  }, [rateDialogOpen])

  const fetchInspections = useCallback(async () => {
    setIsLoading(true)
    try {
      // Fetch both pending and completed inspection requests
      const [pendingRes, completedRes] = await Promise.all([
        fetch('/api/inspections/list'),
        fetch('/api/inspections/completed'),
      ])
      
      if (!pendingRes.ok || !completedRes.ok) throw new Error('Failed to fetch')
      
      const pendingData: InspectionItem[] = await pendingRes.json()
      const completedData: InspectionItem[] = await completedRes.json()
      
      // Combine both lists
      const allData = [...(pendingData || []), ...(completedData || [])]

      // Enrich each inspection with preparation rates and confirmation details
      const enriched = await Promise.all(
        allData.filter(Boolean).map(async (insp) => {
          if (!insp || !insp.id) return null
          
          try {
            const [ratesRes, confirmRes] = await Promise.all([
              supabase
                .from('preparation_rates')
                .select('*')
                .eq('inspection_id', insp.id),
              fetch(`/api/inspections/${insp.id}/confirmations`).then(r => r.ok ? r.json() : []),
            ])
            
            // Use inspection_batches from API response (already includes chemicals & details)
            const enrichedBatches = (insp.inspection_batches || []).map((batch: any) => ({
              ...batch,
              measurement_unit: batch.chemicals?.measurement_unit || 'units'
            }))

            return {
              ...insp,
              inspection_batches: enrichedBatches,
              prep_rates: ratesRes.data || [],
              confirmed_departments: (Array.isArray(confirmRes) ? confirmRes : []).map((c: any) => c.department),
            }
          } catch (err) {
            console.error('[v0] Enrichment error for inspection', insp.id, err)
            return null
          }
        })
      )

      setInspections(enriched.filter(Boolean) as InspectionItem[])
    } catch (err) {
      toast.error('Failed to load inspection requests')
    } finally {
      setIsLoading(false)
    }
  }, [user])

  const openRateDialog = (inspection: InspectionItem) => {
    setSelectedInspection(inspection)
    setSelectedBatch(null) // Reset batch selection
    // Reset form
    setRateForm({
      preparation_rate: '',
      rate_unit: 'ml/L',
      dilution_ratio: '',
      concentration_percentage: '',
      application_method: '',
      research_notes: '',
    })
    setRateDialogOpen(true)
  }

  const selectBatchForRate = (batch: any) => {
    setSelectedBatch(batch)
    // Pre-fill from existing rate for this specific chemical if available
    const existing = selectedInspection?.prep_rates?.find(r => r.chemical_id === batch.chemical_id)
    setRateForm({
      preparation_rate: existing?.preparation_rate?.toString() || '',
      rate_unit: existing?.rate_unit || 'ml/L',
      dilution_ratio: existing?.dilution_ratio || '',
      concentration_percentage: existing?.concentration_percentage?.toString() || '',
      application_method: existing?.application_method || '',
      research_notes: existing?.research_notes || '',
    })
  }

  const openConfirmDialog = (inspection: InspectionItem) => {
    setSelectedInspection(inspection)
    setConfirmRemarks('')
    setConfirmDialogOpen(true)
  }

  const handleSubmitRates = async () => {
    if (!selectedInspection || !user || !selectedBatch) {
      if (!selectedBatch) {
        toast.error('Please select a chemical first')
      }
      return
    }
    if (!rateForm.preparation_rate) {
      toast.error('Preparation rate is required')
      return
    }

    setSubmitting(true)
    try {
      // Find existing rate for this specific chemical
      const existing = selectedInspection.prep_rates?.find(r => r.chemical_id === selectedBatch.chemical_id)

      const payload = {
        inspection_id: selectedInspection.id,
        batch_id: selectedBatch.id,
        batch_number: selectedBatch.batch_number,
        chemical_id: selectedBatch.chemical_id,
        preparation_rate: parseFloat(rateForm.preparation_rate),
        rate_unit: rateForm.rate_unit,
        dilution_ratio: rateForm.dilution_ratio || null,
        concentration_percentage: rateForm.concentration_percentage ? parseFloat(rateForm.concentration_percentage) : null,
        application_method: rateForm.application_method || null,
        research_notes: rateForm.research_notes || null,
        provided_by_user_id: user.id,
        status: 'submitted',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      if (existing?.id) {
        const { error } = await supabase
          .from('preparation_rates')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('preparation_rates')
          .insert(payload)
        if (error) throw error
      }

      toast.success(`Rate submitted for ${selectedBatch.chemicals?.name || 'chemical'}`)
      
      // Immediately update local state
      setInspections(prev =>
        prev.map(insp =>
          insp.id === selectedInspection.id
            ? { 
                ...insp, 
                prep_rates: [
                  ...(insp.prep_rates?.filter(r => r.chemical_id !== selectedBatch.chemical_id) || []),
                  { ...payload, chemicals: selectedBatch.chemicals } as any
                ]
              }
            : insp
        )
      )
      
      // Reset batch selection but keep dialog open for next chemical
      setSelectedBatch(null)
      setRateForm({
        preparation_rate: '',
        rate_unit: 'ml/L',
        dilution_ratio: '',
        concentration_percentage: '',
        application_method: '',
        research_notes: '',
      })
      
      // Fetch fresh data to ensure DB consistency
      // Only refresh if the rate dialog is not open (to avoid interrupting the user)
      if (!rateDialogOpen) {
        fetchInspections()
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit rates')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteRate = async () => {
    if (!selectedInspection || !selectedBatch) return
    
    const rateId = selectedInspection.prep_rates?.find(r => r.batch_id === selectedBatch.id)?.id
    if (!rateId) {
      toast.error('Rate not found')
      return
    }
    
    if (!window.confirm(`Delete rate for ${selectedBatch.chemicals?.name}? This cannot be undone.`)) {
      return
    }
    
    setSubmitting(true)
    try {
      const { error } = await supabase
        .from('preparation_rates')
        .delete()
        .eq('id', rateId)
      
      if (error) throw error
      
      toast.success('Rate deleted successfully')
      
      // Update local state
      setInspections(prev =>
        prev.map(insp =>
          insp.id === selectedInspection.id
            ? { 
                ...insp, 
                prep_rates: insp.prep_rates?.filter(r => r.id !== rateId) || []
              }
            : insp
        )
      )
      
      setSelectedBatch(null)
      setRateForm({
        preparation_rate: '',
        rate_unit: 'ml/L',
        dilution_ratio: '',
        concentration_percentage: '',
        application_method: '',
        research_notes: '',
      })
      
      // Only refresh if the rate dialog is not open
      if (!rateDialogOpen) {
        fetchInspections()
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete rate')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmInspection = async () => {
    if (!selectedInspection || !user) return
    setConfirming(true)
    try {
      const res = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspectionId: selectedInspection.id,
          userId: user.id,
          department: 'Research',
          remarks: confirmRemarks || 'Research Staff confirms batch inspection and preparation rates reviewed.',
        }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Failed to confirm')
      toast.success('Research confirmation submitted')
      setConfirmDialogOpen(false)
      // Refresh after closing the dialog
      setTimeout(() => {
        fetchInspections()
      }, 300)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit confirmation')
    } finally {
      setConfirming(false)
    }
  }

  const openPreparationGuide = async (batch: any) => {
    setGuideBatch(batch)
    setGuideDialogOpen(true)
    setGuideLoading(true)

    try {
      const chemicalName = batch.chemicals?.name || `Chemical #${batch.chemical_id}`
      
      // Fetch preparation info from chemical_preparation_info table
      const { data: prepInfoData, error: prepError } = await supabase
        .from("chemical_preparation_info")
        .select("id, preparation_instructions, storage_instructions, safety_notes, evidence_image_url, created_at")
        .eq("chemical_id", batch.chemical_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()

      if (prepError) throw prepError

      console.log("[v0] Loaded preparation info for batch:", batch.batch_number, prepInfoData)
      setGuideData(prepInfoData)
    } catch (error: any) {
      console.error("[v0] Failed to load preparation guide:", error)
      toast.error("Failed to load preparation guide", {
        description: error?.message || "Please try again",
      })
      setGuideData(null)
    } finally {
      setGuideLoading(false)
    }
  }

  const hasExistingRate = selectedBatch && selectedInspection?.prep_rates?.some(r => r.batch_id === selectedBatch.id)

  const hasSubmittedRate = (insp: InspectionItem | null | undefined) => {
    if (!insp) return false
    return (insp.prep_rates?.length || 0) > 0
  }
  const hasConfirmed = (insp: InspectionItem | null | undefined) => {
    if (!insp) return false
    return insp.confirmed_departments?.includes('Research') || false
  }

  // For Research Staff: "pending" means no rates submitted yet,
  // "completed" means rates have been submitted (regardless of overall inspection status)
  const pendingInspections = inspections.filter(i => {
    if (!i) return false
    const hasRate = (i.prep_rates?.length || 0) > 0
    return !hasRate
  })
  
  const completedInspections = inspections.filter(i => {
    if (!i) return false
    const hasRate = (i.prep_rates?.length || 0) > 0
    return hasRate
  })

  const statusColor = (status: string) => {
    if (status === 'completed') return 'bg-emerald-100 text-emerald-800 border-emerald-300'
    if (status === 'pending') return 'bg-amber-100 text-amber-800 border-amber-300'
    return 'bg-slate-100 text-slate-700 border-slate-200'
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-primary" />
          Batch Inspection — Research Staff
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Review inspection requests, submit preparation rates, and confirm batches for issuance.
        </p>
      </div>

      {/* Role info alert */}
      <Alert className="border-primary/20 bg-primary/5">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm">
          As Research Staff, your role is to submit preparation rates (dilution ratios, concentration, application method)
          for each inspected batch and confirm the batch meets quality standards before it can be issued to field staff.
        </AlertDescription>
      </Alert>

      {/* Tabs: Pending / Completed */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="pending" className="gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Pending
            {pendingInspections.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-medium">
                {pendingInspections.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="completed" className="gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Rate Submitted
            {completedInspections.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-medium">
                {completedInspections.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Pending Inspections */}
        <TabsContent value="pending" className="mt-0 space-y-3">
          {pendingInspections.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-14 text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                  <FileSearch className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">No pending inspections</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Inspection requests from the Head Office Storekeeper will appear here.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            pendingInspections.map((insp) => (
              <InspectionCard
                key={insp.id}
                inspection={insp}
                hasRate={hasSubmittedRate(insp)}
                hasConfirmed={hasConfirmed(insp)}
                statusColor={statusColor}
                onSubmitRate={() => openRateDialog(insp)}
                onConfirm={() => openConfirmDialog(insp)}
              />
            ))
          )}
        </TabsContent>

        {/* Completed Inspections */}
        <TabsContent value="completed" className="mt-0 space-y-3">
          {completedInspections.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No completed inspections yet.
              </CardContent>
            </Card>
          ) : (
            completedInspections.map((insp) => (
              <InspectionCard
                key={insp.id}
                inspection={insp}
                hasRate={hasSubmittedRate(insp)}
                hasConfirmed={hasConfirmed(insp)}
                statusColor={statusColor}
                onSubmitRate={() => openRateDialog(insp)}
                onConfirm={() => openConfirmDialog(insp)}
                readOnly
              />
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Preparation Rate Submission Dialog */}
      <Dialog open={rateDialogOpen} onOpenChange={setRateDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Beaker className="h-5 w-5 text-primary" />
              Submit Preparation Rate
            </DialogTitle>
            <DialogDescription>
              For inspection <strong>{selectedInspection?.request_number}</strong>.
              Submit the research-approved preparation rate and dilution specifications.
            </DialogDescription>
          </DialogHeader>

          {/* Step 1: Select Chemical with Detailed Info */}
          {!selectedBatch ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Select a chemical to submit rate</p>
              <div className="space-y-2 max-h-[400px] overflow-y-auto border rounded-lg p-2">
                {(selectedInspection?.inspection_batches || []).length > 0 ? (
                  (selectedInspection.inspection_batches).map((batch: any) => {
                    const hasRate = selectedInspection?.prep_rates?.some(r => r.batch_id === batch.id)
                    const receipt = batch.receipt_info // Contains supplier, expiry, quantity, etc.
                    
                    return (
                      <button
                        key={batch.id}
                        type="button"
                        onClick={() => selectBatchForRate(batch)}
                        className={`w-full text-left p-3 rounded-lg border transition-all ${
                          hasRate 
                            ? 'border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50' 
                            : 'border-border hover:border-primary/40 hover:bg-muted/30'
                        }`}
                      >
                        <div className="space-y-2">
                          {/* Chemical Name & Status */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <p className="font-semibold text-sm">{batch.chemicals?.name || 'Unknown Chemical'}</p>
                              <p className="text-xs text-muted-foreground">Batch: {batch.batch_number}</p>
                            </div>
                            {hasRate ? (
                              <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 border">
                                ✓ Submitted
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50">
                                Pending
                              </Badge>
                            )}
                          </div>
                          
                          {/* Chemical Details Grid */}
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40 text-xs">
                            <div>
                              <p className="font-medium text-muted-foreground">Quantity:</p>
                              <p>{batch.expected_quantity || 0} {batch.measurement_unit || 'units'}</p>
                            </div>
                            <div>
                              <p className="font-medium text-muted-foreground">Expiry:</p>
                              <p>{batch.expiry_date ? new Date(batch.expiry_date).toLocaleDateString() : 'N/A'}</p>
                            </div>
                            <div className="col-span-2">
                              <p className="font-medium text-muted-foreground">Supplier:</p>
                              <p>{batch.supplier_name || 'Unknown'}</p>
                            </div>
                          </div>
                        </div>
                      </button>
                    )
                  })
                ) : (
                  <div className="text-center py-8">
                    <AlertTriangle className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">No chemicals found in this inspection</p>
                    <p className="text-xs text-muted-foreground mt-1">Ensure batches have been added to this inspection request</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Step 2: Submit Rate Form with Chemical Details */
            <div className="space-y-4">
              {/* Selected Chemical Header with Details */}
              <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{selectedBatch.chemicals?.name || 'Unknown'}</p>
                    <p className="text-xs text-muted-foreground">Batch: {selectedBatch.batch_number}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedBatch(null)}>
                    Change
                  </Button>
                </div>
                
                {/* Chemical Details Mini Display */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-primary/20 text-xs">
                  <div>
                    <p className="font-medium text-muted-foreground">Quantity</p>
                    <p className="font-semibold">{selectedBatch.expected_quantity || 0} {selectedBatch.measurement_unit}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Expiry</p>
                    <p className="font-semibold">{selectedBatch.expiry_date ? new Date(selectedBatch.expiry_date).toLocaleDateString() : 'N/A'}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Supplier</p>
                    <p className="font-semibold text-xs truncate">{selectedBatch.supplier_name || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Rate Entry Form */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="prep_rate">Preparation Rate <span className="text-destructive">*</span></Label>
                    <Input
                      id="prep_rate"
                      type="number"
                      step="0.01"
                      placeholder="e.g. 2.5"
                      value={rateForm.preparation_rate}
                      onChange={e => setRateForm(f => ({ ...f, preparation_rate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rate_unit">Rate Unit</Label>
                    <Input
                      id="rate_unit"
                      placeholder="e.g. ml/L, g/L"
                      value={rateForm.rate_unit}
                      onChange={e => setRateForm(f => ({ ...f, rate_unit: e.target.value }))}
                    />
                  </div>
                </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dilution">Dilution Ratio</Label>
                <Input
                  id="dilution"
                  placeholder="e.g. 1:100"
                  value={rateForm.dilution_ratio}
                  onChange={e => setRateForm(f => ({ ...f, dilution_ratio: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="concentration">Concentration (%)</Label>
                <Input
                  id="concentration"
                  type="number"
                  step="0.1"
                  placeholder="e.g. 5.0"
                  value={rateForm.concentration_percentage}
                  onChange={e => setRateForm(f => ({ ...f, concentration_percentage: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="application">Application Method</Label>
              <Input
                id="application"
                placeholder="e.g. Foliar spray, soil drench"
                value={rateForm.application_method}
                onChange={e => setRateForm(f => ({ ...f, application_method: e.target.value }))}
              />
            </div>

              <div className="space-y-1.5">
                <Label htmlFor="research_notes">Research Notes</Label>
                <Textarea
                  id="research_notes"
                  placeholder="Additional observations, storage recommendations, safety precautions..."
                  rows={3}
                  value={rateForm.research_notes}
                  onChange={e => setRateForm(f => ({ ...f, research_notes: e.target.value }))}
                  className="resize-none"
                />
              </div>
            </div>
          )}

          <DialogFooter className="justify-between">
            <div className="flex gap-2">
              {selectedBatch && hasExistingRate && (
                <Button 
                  variant="destructive" 
                  onClick={handleDeleteRate} 
                  disabled={submitting}
                  className="gap-2"
                >
                  Delete Rate
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setRateDialogOpen(false); setSelectedBatch(null) }} disabled={submitting}>
                {selectedBatch ? 'Cancel' : 'Close'}
              </Button>
              {selectedBatch && (
                <Button onClick={handleSubmitRates} disabled={submitting} className="gap-2">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {hasExistingRate ? 'Update' : 'Submit'} Rate
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Research Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Research Confirmation
            </DialogTitle>
            <DialogDescription>
              Confirm that <strong>{selectedInspection?.request_number}</strong> has been reviewed
              by Research Staff and the preparation rates are accurate.
            </DialogDescription>
          </DialogHeader>

          {!hasSubmittedRate(selectedInspection) && (
            <Alert className="border-amber-200 bg-amber-50">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-sm text-amber-800">
                No preparation rate has been submitted yet. Please submit rates before confirming.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2 py-2">
            <Label htmlFor="confirm_remarks">Remarks (optional)</Label>
            <Textarea
              id="confirm_remarks"
              placeholder="Any additional notes from your research review..."
              rows={3}
              value={confirmRemarks}
              onChange={e => setConfirmRemarks(e.target.value)}
              className="resize-none"
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(false)} disabled={confirming}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmInspection}
              disabled={confirming || !hasSubmittedRate(selectedInspection)}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700"
            >
              {confirming && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface InspectionCardProps {
  inspection: InspectionItem
  hasRate: boolean
  hasConfirmed: boolean
  statusColor: (s: string) => string
  onSubmitRate: () => void
  onConfirm: () => void
  readOnly?: boolean
}

function InspectionCard({
  inspection,
  hasRate,
  hasConfirmed,
  statusColor,
  onSubmitRate,
  onConfirm,
  readOnly = false,
}: InspectionCardProps) {
  const batches = inspection.inspection_batches || []

  return (
    <Card className={hasConfirmed ? 'border-emerald-200 bg-emerald-50/20' : 'border-amber-200 bg-amber-50/20'}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-muted-foreground" />
              {inspection.request_number}
            </CardTitle>
            <CardDescription className="mt-0.5">
              {new Date(inspection.created_at).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'short', year: 'numeric',
              })}
            </CardDescription>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Badge variant="outline" className={statusColor(inspection.status)}>
              {inspection.status}
            </Badge>
            {hasConfirmed && (
              <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-xs">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Research Confirmed
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Chemicals in this batch */}
        {batches.length > 0 && (
          <div className="rounded-md border bg-background/80 divide-y">
            {batches.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-medium">{b.chemicals?.name || 'Unknown Chemical'}</span>
                </div>
                <span className="text-xs text-muted-foreground">Batch: {b.batch_number}</span>
              </div>
            ))}
          </div>
        )}

        {/* Rate status */}
        <div className="flex items-center gap-2 text-sm">
          {hasRate ? (
            <span className="flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Preparation rate submitted
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              No preparation rate yet
            </span>
          )}
        </div>

        {/* Actions */}
        {!readOnly && (
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              variant={hasRate ? 'outline' : 'default'}
              onClick={onSubmitRate}
              className="flex-1 gap-1.5"
            >
              <Beaker className="h-3.5 w-3.5" />
              {hasRate ? 'Edit Rate' : 'Submit Rate'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onConfirm}
              disabled={!hasRate || hasConfirmed}
              className={`flex-1 gap-1.5 ${
                hasConfirmed
                  ? 'border-emerald-300 text-emerald-700 bg-emerald-50'
                  : 'border-primary text-primary hover:bg-primary/5'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {hasConfirmed ? 'Confirmed' : 'Confirm'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
