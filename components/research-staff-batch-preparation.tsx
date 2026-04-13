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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Beaker,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ChevronRight,
  Eye,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface InspectionBatch {
  id: string
  batch_number: string
  chemical_id: number
  chemical_name: string
  quantity_expected: number
  measurement_unit?: string
}

interface InspectionRequest {
  id: string
  request_number: string
  status: string
  created_at: string
  location_id: number
  inspection_batches?: InspectionBatch[]
}

interface PreparationRate {
  id?: number
  inspection_id: string
  chemical_id: number
  preparation_rate: number
  rate_unit: string
  dilution_ratio: string
  concentration_percentage: number
  application_method: string
  research_notes: string
  status: string
}

export function ResearchStaffBatchPreparation() {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<InspectionRequest[]>([])
  const [isLoading, setIsLoading] = useState(true)
  
  // Rate submission dialog state
  const [rateDialogOpen, setRateDialogOpen] = useState(false)
  const [selectedInspection, setSelectedInspection] = useState<InspectionRequest | null>(null)
  const [selectedBatch, setSelectedBatch] = useState<InspectionBatch | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [existingRates, setExistingRates] = useState<Map<string, PreparationRate>>(new Map())

  const [rateForm, setRateForm] = useState({
    preparation_rate: '',
    rate_unit: 'ml/L',
    dilution_ratio: '',
    concentration_percentage: '',
    application_method: '',
    research_notes: '',
  })

  // Detail view state
  const [detailViewOpen, setDetailViewOpen] = useState(false)
  const [viewingBatch, setViewingBatch] = useState<InspectionBatch | null>(null)
  const [batchDetails, setBatchDetails] = useState<any>(null)

  useEffect(() => {
    const stored = localStorage.getItem('qcc_user')
    if (stored) {
      try { setUser(JSON.parse(stored)) } catch {}
    }
  }, [])

  useEffect(() => {
    if (user) fetchInspections()
  }, [user])

  const fetchInspections = useCallback(async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/inspections/list', { 
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || `Failed to fetch inspections: ${response.status}`)
      }
      
      const data: InspectionRequest[] = await response.json()
      const validData = Array.isArray(data) ? data.filter(Boolean) : []
      setInspections(validData || [])
      
      console.log(`[v0] Loaded ${validData.length} inspections for research staff`)
      
      // Fetch existing preparation rates for all batches
      if (validData.length > 0) {
        await fetchExistingRates(validData)
      }
    } catch (error) {
      console.error('[v0] Error loading inspections:', error)
      if (error instanceof Error) {
        toast.error(`Failed to load inspections: ${error.message}`)
      } else {
        toast.error('Failed to load inspections')
      }
      setInspections([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  const fetchExistingRates = async (inspectionList: InspectionRequest[]) => {
    try {
      const ratesMap = new Map<string, PreparationRate>()
      
      for (const insp of inspectionList) {
        if (insp.inspection_batches) {
          for (const batch of insp.inspection_batches) {
            const { data } = await supabase
              .from('preparation_rates')
              .select('*')
              .eq('inspection_id', insp.id)
              .eq('chemical_id', batch.chemical_id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            
            if (data) {
              ratesMap.set(`${insp.id}-${batch.chemical_id}`, data)
            }
          }
        }
      }
      
      setExistingRates(ratesMap)
    } catch (error) {
      console.error('Error fetching rates:', error)
    }
  }

  const openRateDialog = async (inspection: InspectionRequest, batch: InspectionBatch) => {
    setSelectedInspection(inspection)
    setSelectedBatch(batch)
    
    // Check if rate already exists
    const key = `${inspection.id}-${batch.chemical_id}`
    const existing = existingRates.get(key)
    
    if (existing) {
      setRateForm({
        preparation_rate: String(existing.preparation_rate),
        rate_unit: existing.rate_unit || 'ml/L',
        dilution_ratio: existing.dilution_ratio || '',
        concentration_percentage: String(existing.concentration_percentage || ''),
        application_method: existing.application_method || '',
        research_notes: existing.research_notes || '',
      })
    } else {
      setRateForm({
        preparation_rate: '',
        rate_unit: 'ml/L',
        dilution_ratio: '',
        concentration_percentage: '',
        application_method: '',
        research_notes: '',
      })
    }
    
    setRateDialogOpen(true)
  }

  const handleSubmitRate = async () => {
    if (!selectedInspection || !selectedBatch) return
    if (!user?.id) {
      toast.error('User session missing. Please sign in again.')
      return
    }
    
    if (!rateForm.preparation_rate) {
      toast.error('Please enter the preparation rate')
      return
    }

    try {
      setSubmitting(true)
      
      const payload = {
        inspection_id: selectedInspection.id,
        chemical_id: selectedBatch.chemical_id,
        batch_number: selectedBatch.batch_number,
        preparation_rate: parseFloat(rateForm.preparation_rate),
        rate_unit: rateForm.rate_unit,
        dilution_ratio: rateForm.dilution_ratio,
        concentration_percentage: parseFloat(rateForm.concentration_percentage) || 0,
        application_method: rateForm.application_method,
        research_notes: rateForm.research_notes,
        status: 'pending',
        recorded_by: user?.id,
      }

      const response = await fetch('/api/preparation-rates/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(error.error || error.message || `Failed to save preparation rate (${response.status})`)
      }

      toast.success('Preparation rate recorded successfully')
      setRateDialogOpen(false)
      
      // Refresh data
      await fetchInspections()
    } catch (error: any) {
      toast.error(error.message || 'Failed to save preparation rate')
      console.error(error)
    } finally {
      setSubmitting(false)
    }
  }

  const openDetailView = async (batch: InspectionBatch) => {
    setViewingBatch(batch)
    try {
      // Fetch chemical details
      const { data } = await supabase
        .from('chemicals')
        .select('*')
        .eq('id', batch.chemical_id)
        .single()
      
      // Fetch latest preparation rates
      const { data: rates } = await supabase
        .from('preparation_rates')
        .select('*')
        .eq('chemical_id', batch.chemical_id)
        .order('created_at', { ascending: false })
        .limit(5)
      
      setBatchDetails({
        chemical: data,
        rates: rates || [],
      })
    } catch (error) {
      toast.error('Failed to load chemical details')
    }
    setDetailViewOpen(true)
  }

  const getExistingRate = (inspectionId: string, chemicalId: number) => {
    return existingRates.get(`${inspectionId}-${chemicalId}`)
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold">Batch Inspection - Preparation Rates</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Record preparation rates for chemicals in batch inspections
        </p>
      </div>

      {/* Inspections List */}
      {inspections.length === 0 ? (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            No batch inspections available. Contact your administrator.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-3">
          {inspections.map((inspection) => (
            <Card key={inspection.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                    <CardDescription>
                      Status: <Badge variant="outline" className="ml-1">{inspection.status}</Badge>
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {inspection.inspection_batches && inspection.inspection_batches.length > 0 ? (
                  <div className="space-y-2">
                    {inspection.inspection_batches.map((batch) => {
                      const existingRate = getExistingRate(inspection.id, batch.chemical_id)
                      return (
                        <div
                          key={`${inspection.id}-${batch.id}`}
                          className="flex items-center justify-between p-3 rounded-lg border"
                        >
                          <div className="space-y-1">
                            <div className="font-medium text-sm">{batch.chemical_name}</div>
                            <div className="text-xs text-muted-foreground">
                              Batch: {batch.batch_number} • Qty: {batch.quantity_expected} {batch.measurement_unit || 'units'}
                            </div>
                            {existingRate && (
                              <div className="text-xs text-green-600 font-medium">
                                ✓ Prep Rate: {existingRate.preparation_rate} {existingRate.rate_unit}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openDetailView(batch)}
                              className="gap-1"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">View</span>
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => openRateDialog(inspection, batch)}
                              className="gap-1"
                            >
                              {existingRate ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Edit</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Add Rate</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No batches in this inspection</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rate Entry Dialog */}
      <Dialog open={rateDialogOpen} onOpenChange={setRateDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Preparation Rate</DialogTitle>
            <DialogDescription>
              Enter preparation rate details for {selectedBatch?.chemical_name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="prep-rate" className="text-xs font-semibold">
                Preparation Rate *
              </Label>
              <div className="flex gap-2 mt-1">
                <Input
                  id="prep-rate"
                  type="number"
                  placeholder="Enter rate"
                  value={rateForm.preparation_rate}
                  onChange={(e) => setRateForm({ ...rateForm, preparation_rate: e.target.value })}
                  step="0.01"
                  className="flex-1"
                />
                <Select value={rateForm.rate_unit} onValueChange={(v) => setRateForm({ ...rateForm, rate_unit: v })}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ml/L">ml/L</SelectItem>
                    <SelectItem value="g/L">g/L</SelectItem>
                    <SelectItem value="mg/L">mg/L</SelectItem>
                    <SelectItem value="ppm">ppm</SelectItem>
                    <SelectItem value="percent">%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="dilution" className="text-xs font-semibold">
                Dilution Ratio
              </Label>
              <Input
                id="dilution"
                placeholder="e.g., 1:10"
                value={rateForm.dilution_ratio}
                onChange={(e) => setRateForm({ ...rateForm, dilution_ratio: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="concentration" className="text-xs font-semibold">
                Concentration (%)
              </Label>
              <Input
                id="concentration"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={rateForm.concentration_percentage}
                onChange={(e) => setRateForm({ ...rateForm, concentration_percentage: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="method" className="text-xs font-semibold">
                Application Method
              </Label>
              <Select value={rateForm.application_method} onValueChange={(v) => setRateForm({ ...rateForm, application_method: v })}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="spray">Spray</SelectItem>
                  <SelectItem value="dust">Dust</SelectItem>
                  <SelectItem value="granule">Granule</SelectItem>
                  <SelectItem value="fog">Fog</SelectItem>
                  <SelectItem value="drench">Drench</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="notes" className="text-xs font-semibold">
                Research Notes
              </Label>
              <Textarea
                id="notes"
                placeholder="Any special notes or observations..."
                value={rateForm.research_notes}
                onChange={(e) => setRateForm({ ...rateForm, research_notes: e.target.value })}
                className="mt-1 min-h-20"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRateDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitRate} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                'Save Rate'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail View Dialog */}
      <Dialog open={detailViewOpen} onOpenChange={setDetailViewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Chemical Details & Preparation Rates</DialogTitle>
            <DialogDescription>
              {viewingBatch?.chemical_name}
            </DialogDescription>
          </DialogHeader>

          {batchDetails ? (
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {/* Chemical Info */}
              <div className="bg-muted p-3 rounded-lg space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Chemical ID:</span>
                  <span className="font-medium">{batchDetails.chemical?.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name:</span>
                  <span className="font-medium">{batchDetails.chemical?.name}</span>
                </div>
                {batchDetails.chemical?.description && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Description:</span>
                    <span className="font-medium">{batchDetails.chemical.description}</span>
                  </div>
                )}
                {batchDetails.chemical?.standard_rate && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Standard Rate:</span>
                    <span className="font-medium">{batchDetails.chemical.standard_rate}</span>
                  </div>
                )}
              </div>

              {/* Preparation Rates History */}
              {batchDetails.rates && batchDetails.rates.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="font-semibold text-sm">Recent Preparation Rates</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Rate</TableHead>
                        <TableHead className="text-xs">Unit</TableHead>
                        <TableHead className="text-xs">Dilution</TableHead>
                        <TableHead className="text-xs">Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {batchDetails.rates.map((rate: any, idx: number) => (
                        <TableRow key={idx}>
                          <TableCell className="text-xs">{rate.preparation_rate}</TableCell>
                          <TableCell className="text-xs">{rate.rate_unit}</TableCell>
                          <TableCell className="text-xs">{rate.dilution_ratio || '-'}</TableCell>
                          <TableCell className="text-xs">
                            {new Date(rate.created_at).toLocaleDateString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <Alert>
                  <AlertDescription>No preparation rates recorded yet</AlertDescription>
                </Alert>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <Loader2 className="h-6 w-6 animate-spin mx-auto" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
