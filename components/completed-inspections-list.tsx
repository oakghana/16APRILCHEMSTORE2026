'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog'
import {
  ChevronDown, Calendar, User, Package, Beaker, Clock, CheckCircle2, AlertCircle,
  FileText, Settings, TrendingUp
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface CompletedInspection {
  id: string
  batch_number: string
  chemical_name: string
  measurement_unit: string
  quantity_expected: number
  supplier_name: string
  receipt_date: string
  expiry_date: string
  number_of_units: number
  unit_price: number
  inspected_at: string
  inspected_by: number
  quality_rating: number
  remarks: string
  inspection_status: string
  created_at: string
  preparation_details: any
  inspection_entries: any[]
}

const RATING_COLORS: Record<number, { bg: string; text: string; label: string }> = {
  5: { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'Excellent' },
  4: { bg: 'bg-blue-50', text: 'text-blue-700', label: 'Good' },
  3: { bg: 'bg-amber-50', text: 'text-amber-700', label: 'Fair' },
  2: { bg: 'bg-orange-50', text: 'text-orange-700', label: 'Poor' },
  1: { bg: 'bg-red-50', text: 'text-red-700', label: 'Damaged' },
}

export function CompletedInspectionsList() {
  const [inspections, setInspections] = useState<CompletedInspection[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [selectedInspection, setSelectedInspection] = useState<CompletedInspection | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  useEffect(() => {
    fetchCompletedInspections()
  }, [])

  const fetchCompletedInspections = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/completed-inspections')
      if (!response.ok) throw new Error('Failed to fetch')
      const data = await response.json()
      setInspections(data)
    } catch (error) {
      console.error('Error fetching completed inspections:', error)
    } finally {
      setLoading(false)
    }
  }

  const openDetails = (inspection: CompletedInspection) => {
    setSelectedInspection(inspection)
    setIsDialogOpen(true)
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-32 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    )
  }

  if (inspections.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
          <CheckCircle2 className="h-6 w-6 text-muted-foreground/60" />
        </div>
        <p className="text-sm font-medium text-foreground">No completed inspections yet</p>
        <p className="text-xs text-muted-foreground">Completed inspections will appear here</p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-3">
        {inspections.map(inspection => {
          const isExpanded = expandedId === inspection.id
          const ratingInfo = RATING_COLORS[inspection.quality_rating] || RATING_COLORS[3]

          return (
            <Card
              key={inspection.id}
              className="border transition-all hover:shadow-sm overflow-hidden"
            >
              <CardContent className="p-0">
                <div className="divide-y">
                  {/* Header - Summary */}
                  <button
                    onClick={() => setExpandedId(isExpanded ? null : inspection.id)}
                    className="w-full text-left p-4 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {inspection.chemical_name}
                          </h3>
                          <Badge variant="secondary" className="text-xs">
                            #{inspection.batch_number}
                          </Badge>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-xs">
                          <div>
                            <p className="text-muted-foreground">Supplier</p>
                            <p className="font-medium text-foreground truncate">{inspection.supplier_name}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Quantity</p>
                            <p className="font-medium text-foreground">{inspection.quantity_expected} {inspection.measurement_unit}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Inspection Date</p>
                            <p className="font-medium text-foreground">
                              {new Date(inspection.inspected_at).toLocaleDateString('en-GB')}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Quality</p>
                            <Badge 
                              className={cn(
                                'text-xs mt-1',
                                ratingInfo.bg,
                                ratingInfo.text,
                                'border-0'
                              )}
                            >
                              {inspection.quality_rating}/5 {ratingInfo.label}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <ChevronDown
                          className={cn(
                            'h-4 w-4 text-muted-foreground transition-transform',
                            isExpanded && 'rotate-180'
                          )}
                        />
                      </div>
                    </div>
                  </button>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="p-4 bg-muted/20 space-y-4">
                      {/* Chemical & Receipt Details */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-lg bg-background border p-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase">Receipt Information</p>
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Receipt Date:</span>
                              <span className="font-medium">{new Date(inspection.receipt_date).toLocaleDateString('en-GB')}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Expiry Date:</span>
                              <span className="font-medium">{new Date(inspection.expiry_date).toLocaleDateString('en-GB')}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Units Received:</span>
                              <span className="font-medium">{inspection.number_of_units}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Unit Price:</span>
                              <span className="font-medium">GHS {inspection.unit_price?.toFixed(2) || '—'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Inspection Details */}
                        <div className="rounded-lg bg-background border p-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase">Inspection Details</p>
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Inspection Date:</span>
                              <span className="font-medium">{new Date(inspection.inspected_at).toLocaleDateString('en-GB')}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Inspection Time:</span>
                              <span className="font-medium">
                                {new Date(inspection.inspected_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Quality Rating:</span>
                              <span className={cn('font-medium', ratingInfo.text)}>
                                {inspection.quality_rating}/5 - {ratingInfo.label}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Inspected By:</span>
                              <span className="font-medium">User #{inspection.inspected_by}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Remarks */}
                      {inspection.remarks && (
                        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                          <p className="text-xs font-semibold text-blue-900 uppercase mb-1">Inspection Remarks</p>
                          <p className="text-sm text-blue-900">{inspection.remarks}</p>
                        </div>
                      )}

                      {/* Preparation Details */}
                      {inspection.preparation_details && (
                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2">
                          <p className="text-xs font-semibold text-amber-900 uppercase">Preparation Details (by Staff)</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            {inspection.preparation_details.preparation_rate && (
                              <div>
                                <p className="text-amber-700 font-medium">Preparation Rate</p>
                                <p className="text-amber-900">{inspection.preparation_details.preparation_rate} {inspection.preparation_details.rate_unit}</p>
                              </div>
                            )}
                            {inspection.preparation_details.dilution_ratio && (
                              <div>
                                <p className="text-amber-700 font-medium">Dilution Ratio</p>
                                <p className="text-amber-900">{inspection.preparation_details.dilution_ratio}</p>
                              </div>
                            )}
                            {inspection.preparation_details.concentration_percentage && (
                              <div>
                                <p className="text-amber-700 font-medium">Concentration</p>
                                <p className="text-amber-900">{inspection.preparation_details.concentration_percentage}%</p>
                              </div>
                            )}
                            {inspection.preparation_details.application_method && (
                              <div>
                                <p className="text-amber-700 font-medium">Application Method</p>
                                <p className="text-amber-900">{inspection.preparation_details.application_method}</p>
                              </div>
                            )}
                            {inspection.preparation_details.recommended_volume_per_hectare && (
                              <div>
                                <p className="text-amber-700 font-medium">Volume per Hectare</p>
                                <p className="text-amber-900">{inspection.preparation_details.recommended_volume_per_hectare}L</p>
                              </div>
                            )}
                            {inspection.preparation_details.confirmed_at && (
                              <div>
                                <p className="text-amber-700 font-medium">Confirmed At</p>
                                <p className="text-amber-900">{new Date(inspection.preparation_details.confirmed_at).toLocaleDateString('en-GB')}</p>
                              </div>
                            )}
                          </div>
                          {inspection.preparation_details.research_notes && (
                            <div className="pt-2 border-t border-amber-200">
                              <p className="text-amber-700 font-medium text-sm mb-1">Research Notes</p>
                              <p className="text-sm text-amber-900">{inspection.preparation_details.research_notes}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Inspection Entries */}
                      {inspection.inspection_entries.length > 0 && (
                        <div className="rounded-lg bg-green-50 border border-green-200 p-3 space-y-2">
                          <p className="text-xs font-semibold text-green-900 uppercase">Staff Preparation Details ({inspection.inspection_entries.length})</p>
                          <div className="space-y-2">
                            {inspection.inspection_entries.map((entry, idx) => (
                              <div key={idx} className="text-sm bg-white rounded p-2 border border-green-100">
                                <div className="flex justify-between mb-1">
                                  <span className="font-medium text-green-900">Entry {idx + 1}</span>
                                  {entry.submitted_at && (
                                    <span className="text-xs text-green-700">
                                      {new Date(entry.submitted_at).toLocaleString('en-GB')}
                                    </span>
                                  )}
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs text-green-800">
                                  {entry.department && <div><span className="font-medium">Dept:</span> {entry.department}</div>}
                                  {entry.physical_count && <div><span className="font-medium">Physical Count:</span> {entry.physical_count}</div>}
                                  {entry.condition_rating && <div><span className="font-medium">Condition:</span> {entry.condition_rating}</div>}
                                  {entry.storage_compliance !== undefined && (
                                    <div><span className="font-medium">Storage OK:</span> {entry.storage_compliance ? 'Yes' : 'No'}</div>
                                  )}
                                </div>
                                {entry.remarks && (
                                  <p className="text-xs text-green-800 mt-1 italic">{entry.remarks}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Action Button */}
                      <div className="flex gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDetails(inspection)}
                          className="w-full"
                        >
                          <FileText className="h-3.5 w-3.5 mr-1.5" />
                          View Full Report
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Full Details Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          {selectedInspection && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Inspection Report
                </DialogTitle>
                <DialogDescription>
                  Batch #{selectedInspection.batch_number} - {selectedInspection.chemical_name}
                </DialogDescription>
              </DialogHeader>

              <Tabs defaultValue="summary" className="mt-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="summary">Summary</TabsTrigger>
                  <TabsTrigger value="preparation">Preparation</TabsTrigger>
                  <TabsTrigger value="entries">Staff Details</TabsTrigger>
                </TabsList>

                <TabsContent value="summary" className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Chemical Name</p>
                      <p className="text-sm font-semibold">{selectedInspection.chemical_name}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Batch Number</p>
                      <p className="text-sm font-semibold">#{selectedInspection.batch_number}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Supplier</p>
                      <p className="text-sm font-semibold">{selectedInspection.supplier_name}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Quantity</p>
                      <p className="text-sm font-semibold">{selectedInspection.quantity_expected} {selectedInspection.measurement_unit}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Receipt Date</p>
                      <p className="text-sm font-semibold">{new Date(selectedInspection.receipt_date).toLocaleDateString('en-GB')}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Expiry Date</p>
                      <p className="text-sm font-semibold">{new Date(selectedInspection.expiry_date).toLocaleDateString('en-GB')}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Inspection Date</p>
                      <p className="text-sm font-semibold">{new Date(selectedInspection.inspected_at).toLocaleDateString('en-GB')}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Quality Rating</p>
                      <Badge className={cn('text-xs', RATING_COLORS[selectedInspection.quality_rating]?.bg)}>
                        {selectedInspection.quality_rating}/5
                      </Badge>
                    </div>
                  </div>
                  {selectedInspection.remarks && (
                    <div className="pt-2 border-t">
                      <p className="text-xs font-medium text-muted-foreground mb-2">Remarks</p>
                      <p className="text-sm">{selectedInspection.remarks}</p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="preparation" className="space-y-4 mt-4">
                  {selectedInspection.preparation_details ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        {Object.entries(selectedInspection.preparation_details).map(([key, value]) => (
                          value && key !== 'research_notes' && (
                            <div key={key} className="space-y-1">
                              <p className="text-xs font-medium text-muted-foreground capitalize">
                                {key.replace(/_/g, ' ')}
                              </p>
                              <p className="text-sm font-semibold">{String(value)}</p>
                            </div>
                          )
                        ))}
                      </div>
                      {selectedInspection.preparation_details.research_notes && (
                        <div className="pt-2 border-t">
                          <p className="text-xs font-medium text-muted-foreground mb-2">Research Notes</p>
                          <p className="text-sm">{selectedInspection.preparation_details.research_notes}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-6">No preparation details available</p>
                  )}
                </TabsContent>

                <TabsContent value="entries" className="space-y-4 mt-4">
                  {selectedInspection.inspection_entries.length > 0 ? (
                    <div className="space-y-3">
                      {selectedInspection.inspection_entries.map((entry, idx) => (
                        <div key={idx} className="border rounded-lg p-3 space-y-2">
                          <div className="flex justify-between items-start">
                            <p className="font-semibold text-sm">Entry {idx + 1}</p>
                            {entry.submitted_at && (
                              <p className="text-xs text-muted-foreground">
                                {new Date(entry.submitted_at).toLocaleString('en-GB')}
                              </p>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            {Object.entries(entry).map(([key, value]) => (
                              value && key !== 'id' && key !== 'inspection_id' && key !== 'batch_id' && (
                                <div key={key}>
                                  <p className="text-xs text-muted-foreground capitalize">{key.replace(/_/g, ' ')}</p>
                                  <p className="font-medium text-foreground">{String(value)}</p>
                                </div>
                              )
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-6">No staff preparation details available</p>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
