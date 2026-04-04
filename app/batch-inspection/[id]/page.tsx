'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDateToDDMMYYYY, formatDateTimeToDDMMYYYY } from '@/lib/date-formatter'
import { StorekeeperRateEntry } from '@/components/storekeeper-rate-entry'
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Info,
  ArrowLeft,
  Calendar,
  User,
  MapPin,
  FileText,
  Loader2,
  Package,
} from 'lucide-react'

const REQUIRED_DEPARTMENTS = ['Audit', 'Procurement', 'Security', 'User Department']

export default function BatchInspectionDetailPage() {
  const params = useParams()
  const router = useRouter()
  const inspectionId = params.id as string

  const [inspection, setInspection] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (inspectionId) {
      loadInspectionDetails()
    }
  }, [inspectionId])

  const loadInspectionDetails = async () => {
    try {
      setIsLoading(true)
      setError(null)

      // Use service-role API to bypass RLS restrictions on inspection_requests
      const res = await fetch(`/api/inspections/${inspectionId}/detail`)
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to load inspection')
      }
      const data = await res.json()
      setInspection(data)
    } catch (err: any) {
      console.error('Error loading inspection details:', err)
      setError(err.message || 'Failed to load inspection details')
    } finally {
      setIsLoading(false)
    }
  }

  // Derive confirmations from the enriched inspection object
  const confirmations = inspection?.inspection_confirmations || []

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card>
          <CardContent className="pt-6 flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <p>Loading inspection details...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!inspection) {
    return (
      <div className="space-y-4 p-6">
        <Button variant="ghost" onClick={() => router.back()} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            {error || 'Inspection not found. It may have been deleted or you may not have permission to view it.'}
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  // Calculate confirmation progress
  const confirmationMap: { [key: string]: any } = {}
  confirmations.forEach(conf => {
    confirmationMap[conf.department] = conf
  })

  const confirmedCount = Object.keys(confirmationMap).filter(dept => confirmationMap[dept].confirmed_at).length
  const totalRequired = REQUIRED_DEPARTMENTS.length
  const allConfirmed = confirmedCount === totalRequired

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800 border-green-300'
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300'
      case 'in_progress':
        return 'bg-blue-100 text-blue-800 border-blue-300'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300'
    }
  }

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-50 text-green-700 border-green-200'
      case 'pending':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200'
      case 'in_progress':
        return 'bg-blue-50 text-blue-700 border-blue-200'
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200'
    }
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header with Back Button */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => router.back()} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to Batch Inspection
        </Button>
        <Badge variant="outline" className={getStatusBadgeVariant(inspection.status)}>
          {inspection.status?.toUpperCase()}
        </Badge>
      </div>

      {/* Main Title and Summary */}
      <div>
        <h1 className="text-4xl font-bold tracking-tight mb-2">{inspection.request_number}</h1>
        <p className="text-gray-600">Batch inspection request and confirmation tracking</p>
      </div>

      {/* Summary Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Request ID</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{inspection.request_number}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Date Raised</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Date(inspection.created_at).toLocaleDateString('en-GB')}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Confirmations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {confirmedCount}/{totalRequired}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overall Status</CardTitle>
          </CardHeader>
          <CardContent>
            {allConfirmed ? (
              <Badge className="bg-green-600">Completed</Badge>
            ) : (
              <Badge variant="outline" className="bg-yellow-50">In Progress</Badge>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="details" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="inspected">Inspected Items</TabsTrigger>
          <TabsTrigger value="confirmations">Confirmations</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="rates" disabled={!allConfirmed}>Rate Entry</TabsTrigger>
        </TabsList>

        {/* Details Tab */}
        <TabsContent value="details" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Inspection Request Details</CardTitle>
              <CardDescription>Complete information about this batch inspection</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Request Information */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">Request Number</p>
                  <p className="text-lg font-semibold">{inspection.request_number}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">Status</p>
                  <Badge className={getStatusColor(inspection.status)}>
                    {inspection.status?.toUpperCase()}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Date Raised
                  </p>
                  <p className="text-lg font-semibold">
                    {formatDateToDDMMYYYY(inspection.created_at)}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <User className="h-4 w-4" /> Initiated By
                  </p>
                  <p className="text-lg font-semibold">{inspection.initiated_by_name || 'N/A'}</p>
                </div>

                {inspection.scheduled_date && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">Scheduled Date</p>
                    <p className="text-lg font-semibold">
                      {formatDateToDDMMYYYY(inspection.scheduled_date)}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <MapPin className="h-4 w-4" /> Location
                  </p>
                  <p className="text-lg font-semibold">{inspection.location_name || 'N/A'}</p>
                </div>
              </div>

              {/* Batches Section - Now showing what was inspected */}
              {inspection.inspection_batches && inspection.inspection_batches.length > 0 && (
                <div className="border-t pt-6">
                  <p className="text-sm font-medium text-muted-foreground flex items-center gap-2 mb-4">
                    <Package className="h-4 w-4" /> Chemicals Inspected
                  </p>
                  <div className="space-y-3">
                    {inspection.inspection_batches.map((batch: any) => {
                      // Get actual inspected quantity from inspection_entries
                      const inspectedQty = batch.inspection_entries
                        ? batch.inspection_entries.reduce((sum: number, entry: any) => sum + (entry.quantity_inspected || 0), 0)
                        : batch.expected_quantity
                      
                      return (
                        <div key={batch.id} className="flex items-start justify-between p-4 bg-gradient-to-r from-slate-50 to-blue-50 rounded-lg border border-blue-200">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <p className="font-semibold text-sm text-slate-900">{batch.chemicals?.name || 'Unknown Chemical'}</p>
                              <Badge variant="outline" className={batch.is_locked ? 'bg-green-50 text-green-700 border-green-300' : 'bg-amber-50 text-amber-700 border-amber-300'}>
                                {batch.is_locked ? 'Inspected' : 'Pending'}
                              </Badge>
                            </div>
                            <div className="grid gap-2 text-xs text-muted-foreground">
                              <div className="flex items-center gap-6">
                                <span>Expected: <strong className="text-slate-700">{batch.expected_quantity} {batch.chemicals?.measurement_unit || ''}</strong></span>
                                <span>Inspected: <strong className="text-green-700">{inspectedQty} {batch.chemicals?.measurement_unit || ''}</strong></span>
                              </div>
                              <p>Batch: {batch.batch_number}</p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Notes Section */}
              {inspection.notes && (
                <div className="border-t pt-6">
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                      <FileText className="h-4 w-4" /> Notes
                    </p>
                    <div className="bg-slate-50 rounded-lg p-4 text-sm text-slate-700 whitespace-pre-wrap">
                      {inspection.notes}
                    </div>
                  </div>
                </div>
              )}

              {/* Storekeeper Confirmation Status */}
              {inspection.ho_storekeeper_id && (
                <div className="border-t pt-6">
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-muted-foreground">Head Office Storekeeper</p>
                    <div className="flex items-center gap-2">
                      {inspection.ho_storekeeper_present ? (
                        <>
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                          <span className="text-green-700 font-medium">Present during inspection</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-5 w-5 text-gray-400" />
                          <span className="text-gray-600">Storekeeper status pending</span>
                        </>
                      )}
                    </div>
                    {inspection.ho_storekeeper_confirmed_at && (
                      <p className="text-xs text-muted-foreground">
                        Confirmed on {formatDateTimeToDDMMYYYY(inspection.ho_storekeeper_confirmed_at)}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Inspected Items Tab */}
        <TabsContent value="inspected" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Chemicals & Quantities Inspected</CardTitle>
              <CardDescription>Summary of chemicals inspected by the inspection team with actual quantities inspected</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {inspection.inspection_batches && inspection.inspection_batches.length > 0 ? (
                <div className="space-y-4">
                  {inspection.inspection_batches.map((batch: any) => {
                    const inspectedQty = batch.inspection_entries
                      ? batch.inspection_entries.reduce((sum: number, entry: any) => sum + (entry.quantity_inspected || 0), 0)
                      : 0
                    const completionPercentage = batch.expected_quantity > 0
                      ? Math.round((inspectedQty / batch.expected_quantity) * 100)
                      : 0

                    return (
                      <Card key={batch.id} className="border-l-4 border-l-blue-500 bg-gradient-to-r from-blue-50 to-transparent">
                        <CardContent className="pt-6">
                          <div className="space-y-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <h4 className="font-semibold text-lg text-slate-900">{batch.chemicals?.name || 'Unknown Chemical'}</h4>
                                <p className="text-sm text-muted-foreground mt-1">Batch Number: {batch.batch_number}</p>
                              </div>
                              <Badge className={batch.is_locked ? 'bg-green-600 text-white' : 'bg-amber-600 text-white'}>
                                {batch.is_locked ? 'Completed' : 'In Progress'}
                              </Badge>
                            </div>

                            <div className="grid gap-4 md:grid-cols-3">
                              <div className="bg-white rounded-lg p-3 border border-slate-200">
                                <p className="text-xs font-medium text-muted-foreground mb-1">Expected Quantity</p>
                                <p className="text-2xl font-bold text-slate-900">
                                  {batch.expected_quantity} <span className="text-sm font-normal text-muted-foreground">{batch.chemicals?.measurement_unit || ''}</span>
                                </p>
                              </div>

                              <div className="bg-white rounded-lg p-3 border border-green-200">
                                <p className="text-xs font-medium text-green-700 mb-1">Inspected Quantity</p>
                                <p className="text-2xl font-bold text-green-700">
                                  {inspectedQty} <span className="text-sm font-normal text-green-600">{batch.chemicals?.measurement_unit || ''}</span>
                                </p>
                              </div>

                              <div className="bg-white rounded-lg p-3 border border-blue-200">
                                <p className="text-xs font-medium text-blue-700 mb-1">Completion %</p>
                                <p className="text-2xl font-bold text-blue-700">{completionPercentage}%</p>
                              </div>
                            </div>

                            {batch.inspection_entries && batch.inspection_entries.length > 0 && (
                              <div className="border-t pt-3 mt-3">
                                <p className="text-xs font-semibold text-muted-foreground mb-2">Inspection Entries ({batch.inspection_entries.length})</p>
                                <div className="space-y-1">
                                  {batch.inspection_entries.map((entry: any, idx: number) => (
                                    <div key={entry.id} className="flex justify-between items-center text-xs bg-slate-50 p-2 rounded">
                                      <span className="text-muted-foreground">Entry {idx + 1}</span>
                                      <span className="font-medium">{entry.quantity_inspected} {batch.chemicals?.measurement_unit || ''}</span>
                                      {entry.submitted_at && (
                                        <span className="text-xs text-muted-foreground">{formatDateTimeToDDMMYYYY(entry.submitted_at)}</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Package className="h-12 w-12 text-muted-foreground mx-auto mb-2 opacity-50" />
                  <p className="text-muted-foreground">No chemicals have been inspected yet for this batch.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="confirmations" className="space-y-4">
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              All four departments (Audit, Procurement, Security, and User Department) must confirm before batch is released for staff issuance.
            </AlertDescription>
          </Alert>

          <div className="grid gap-4">
            {REQUIRED_DEPARTMENTS.map(dept => {
              const confirmation = confirmationMap[dept]
              const isConfirmed = confirmation?.confirmed_at

              return (
                <Card
                  key={dept}
                  className={`border-2 transition-all ${
                    isConfirmed
                      ? 'border-green-200 bg-green-50/50'
                      : 'border-amber-200 bg-amber-50/50'
                  }`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{dept} Department</CardTitle>
                      {isConfirmed ? (
                        <Badge className="bg-green-600 gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Confirmed
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-amber-100">
                          <Clock className="h-3 w-3 mr-1" />
                          Pending
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  {confirmation && (
                    <CardContent className="space-y-3 text-sm">
                      {isConfirmed && (
                        <>
                          <div className="flex items-center gap-2 text-green-700">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Confirmed</span>
                          </div>
                          {confirmation.inspector_name && (
                            <div>
                              <p className="font-medium">Inspector: {confirmation.inspector_name}</p>
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {formatDateTimeToDDMMYYYY(confirmation.confirmed_at)}
                          </p>
                        </>
                      )}
                      {confirmation.remarks && (
                        <div className="bg-white rounded p-2 border border-amber-200">
                          <p className="text-xs font-medium text-muted-foreground mb-1">Remarks</p>
                          <p className="text-sm text-slate-700">{confirmation.remarks}</p>
                        </div>
                      )}
                    </CardContent>
                  )}

                  {!confirmation && (
                    <CardContent>
                      <p className="text-sm text-amber-700">Waiting for {dept} confirmation...</p>
                    </CardContent>
                  )}
                </Card>
              )
            })}
          </div>

          {/* Overall Completion Status */}
          <Card className={allConfirmed ? 'border-green-300 bg-green-50' : 'border-amber-300 bg-amber-50'}>
            <CardHeader>
              <CardTitle className="text-lg">Overall Confirmation Status</CardTitle>
            </CardHeader>
            <CardContent>
              {allConfirmed ? (
                <div className="flex items-center gap-3 text-green-700">
                  <CheckCircle2 className="h-8 w-8" />
                  <div>
                    <p className="font-semibold">All Confirmations Complete</p>
                    <p className="text-sm">This batch is ready for release to staff issuance.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold text-amber-900">Awaiting Confirmations</p>
                  <div className="w-full bg-amber-200 rounded-full h-2">
                    <div
                      className="bg-green-600 h-2 rounded-full transition-all"
                      style={{ width: `${(confirmedCount / totalRequired) * 100}%` }}
                    />
                  </div>
                  <p className="text-sm text-amber-800">
                    {confirmedCount} of {totalRequired} departments confirmed
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Timeline Tab */}
        <TabsContent value="timeline" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Inspection Timeline</CardTitle>
              <CardDescription>Key events and confirmations</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Created Event */}
                <div className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="h-3 w-3 rounded-full bg-blue-600 mt-2" />
                    <div className="h-16 w-0.5 bg-gray-300 my-2" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">Inspection Request Created</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(inspection.created_at).toLocaleString('en-GB')}
                    </p>
                    <p className="text-sm text-gray-600 mt-1">by {inspection.initiated_by_name || 'System'}</p>
                  </div>
                </div>

                {/* Department Confirmations */}
                {REQUIRED_DEPARTMENTS.map((dept, idx) => {
                  const confirmation = confirmationMap[dept]
                  const isLast = idx === REQUIRED_DEPARTMENTS.length - 1

                  return (
                    <div key={dept} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <div
                          className={`h-3 w-3 rounded-full ${
                            confirmation?.confirmed_at ? 'bg-green-600' : 'bg-gray-300'
                          } mt-2`}
                        />
                        {!isLast && <div className="h-16 w-0.5 bg-gray-300 my-2" />}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">
                          {dept} {confirmation?.confirmed_at ? 'Confirmed' : 'Pending'}
                        </p>
                        {confirmation?.confirmed_at ? (
                          <>
                            <p className="text-xs text-muted-foreground">
                              {formatDateTimeToDDMMYYYY(confirmation.confirmed_at)}
                            </p>
                            {confirmation.inspector_name && (
                              <p className="text-sm text-gray-600 mt-1">by {confirmation.inspector_name}</p>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-amber-600">Awaiting confirmation</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Rate Entry Tab */}
        <TabsContent value="rates" className="space-y-4">
          {inspection.inspection_batches && inspection.inspection_batches.length > 0 ? (
            <div className="space-y-4">
              {inspection.inspection_batches.map((batch: any) => (
                <StorekeeperRateEntry
                  key={batch.id}
                  inspectionId={inspectionId}
                  batchId={batch.batch_number}
                  isInspectionConfirmed={allConfirmed}
                  onRatesSaved={() => {
                    loadInspectionDetails()
                  }}
                />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">No batches found for this inspection.</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
