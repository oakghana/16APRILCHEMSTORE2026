'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  CheckCircle2,
  Clock,
  Loader2,
  ClipboardCheck,
  AlertTriangle,
  Info,
} from 'lucide-react'
import { toast } from 'sonner'

const REQUIRED_DEPARTMENTS = ['Audit', 'Procurement', 'Security', 'User Department']

// Map all possible role name variants to canonical department names
const roleToDepartmentMap: { [key: string]: string } = {
  'Audit': 'Audit',
  'Audit Inspector': 'Audit',
  'Procurement': 'Procurement',
  'Procurement Inspector': 'Procurement',
  'Security': 'Security',
  'Security Inspector': 'Security',
  'Security Role': 'Security',
  'Security Manager': 'Security',
  'User Department': 'User Department',
  'User Department Inspector': 'User Department',
}

export function InspectionTeamConfirmation() {
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedInspection, setSelectedInspection] = useState<any>(null)
  const [remarks, setRemarks] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  useEffect(() => {
    loadUser()
  }, [])

  useEffect(() => {
    if (user) {
      fetchInspections()
    }
  }, [user])

  const loadUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch {}
  }

  const fetchInspections = async () => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/inspections/list')
      if (!res.ok) throw new Error('Failed to fetch inspections')
      const data = await res.json()
      
      // Fetch confirmation details for each inspection
      const enrichedData = await Promise.all((data || []).map(async (inspection: any) => {
        try {
          const confirmRes = await fetch(`/api/inspections/${inspection.id}/confirmations`)
          if (confirmRes.ok) {
            const confirmations = await confirmRes.json()
            return { ...inspection, inspection_confirmations: confirmations }
          }
        } catch (err) {
          console.error('Failed to fetch confirmations for inspection', inspection.id)
        }
        return inspection
      }))
      
      setInspections(enrichedData || [])
    } catch (err) {
      toast.error('Failed to load inspection requests')
    } finally {
      setIsLoading(false)
    }
  }

  const myDepartment = user?.user_roles?.name ? roleToDepartmentMap[user.user_roles.name] : undefined

  // Check if user is a valid inspection team member
  const isValidInspector = myDepartment && REQUIRED_DEPARTMENTS.includes(myDepartment)

  const hasMySelf = (inspection: any) => {
    const confirmed: string[] = inspection.confirmed_departments || []
    return confirmed.includes(myDepartment || '')
  }

  const isPendingMyConfirmation = (inspection: any) => {
    if (inspection.status !== 'pending') return false
    if (!isValidInspector) return false
    return !hasMySelf(inspection)
  }

  const pendingForMe = inspections.filter(isPendingMyConfirmation)
  const confirmedByMe = inspections.filter(i => hasMySelf(i))
  const completedInspections = inspections.filter(i => i.status === 'completed')

  const handleOpenConfirm = (inspection: any) => {
    setSelectedInspection(inspection)
    setRemarks('')
    setIsDialogOpen(true)
  }

  const handleConfirm = async () => {
    if (!selectedInspection || !user || !myDepartment) return
    setIsSubmitting(true)
    try {
      const res = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspectionId: selectedInspection.id,
          userId: user.id,
          department: myDepartment,
          remarks: remarks || `${myDepartment} confirms physical inspection of batches`,
        }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Failed to confirm')

      if (result.all_confirmed) {
        toast.success(
          'All departments have confirmed. Chemicals are now cleared for issuance.',
        )
      } else {
        toast.success(`${myDepartment} confirmation recorded for ${selectedInspection.request_number}`)
      }
      setIsDialogOpen(false)
      fetchInspections()
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit confirmation')
    } finally {
      setIsSubmitting(false)
    }
  }

  const getConfirmationProgress = (inspection: any) => {
    const confirmed: string[] = inspection.confirmed_departments || []
    return {
      confirmed,
      pending: REQUIRED_DEPARTMENTS.filter(d => !confirmed.includes(d)),
      total: REQUIRED_DEPARTMENTS.length,
      done: confirmed.length,
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (!isValidInspector) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Your role ({user?.user_roles?.name || 'Unknown'}) is not part of the inspection team. Access denied.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Batch Inspection Confirmation</h2>
        <p className="text-sm text-muted-foreground mt-1">
          You are confirming as: <strong>{myDepartment}</strong> Inspector &mdash; Head Office Central Store
        </p>
      </div>

      {/* Role info */}
      <Alert className="border-primary/20 bg-primary/5">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm">
          When the Head Office Storekeeper raises a batch inspection request, all four departments
          (Audit, Procurement, Security, User Department) must individually confirm that the inspected
          items are qualified for use. Only after all four confirmations will the batch be released for
          staff issuance.
        </AlertDescription>
      </Alert>

      {/* Awaiting My Confirmation */}
      <div className="space-y-3">
        <h3 className="font-semibold text-base flex items-center gap-2">
          <Clock className="h-4 w-4 text-amber-500" />
          Awaiting Your Confirmation
          {pendingForMe.length > 0 && (
            <Badge className="bg-amber-100 text-amber-800 border-amber-300 border">
              {pendingForMe.length}
            </Badge>
          )}
        </h3>

        {pendingForMe.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No batch inspections pending your confirmation.
            </CardContent>
          </Card>
        ) : (
          pendingForMe.map(inspection => {
            const progress = getConfirmationProgress(inspection)
            return (
              <Card
                key={inspection.id}
                className="border-amber-200 bg-amber-50/30"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                      <CardDescription>
                        Raised on {new Date(inspection.created_at).toLocaleDateString('en-GB', {
                          day: 'numeric', month: 'short', year: 'numeric',
                        })}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="border-amber-400 text-amber-700 bg-amber-50">
                      Pending
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Batch Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Batch Number</p>
                      <p className="font-medium">{inspection.batch_number || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                      <p className="font-medium">{new Date(inspection.created_at).toLocaleDateString('en-GB')}</p>
                    </div>
                  </div>

                  {/* Supplier Info */}
                  {inspection.supplier && (
                    <div className="bg-slate-50 rounded p-2 text-sm">
                      <p className="font-medium">{inspection.supplier.name}</p>
                      <p className="text-xs text-muted-foreground">{inspection.supplier.contact_person}</p>
                      <p className="text-xs text-muted-foreground">{inspection.supplier.phone}</p>
                    </div>
                  )}

                  {/* Chemicals Summary */}
                  {inspection.inspection_items && inspection.inspection_items.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase">Chemicals to Inspect</p>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {inspection.inspection_items.map((item: any, idx: number) => (
                          <div key={idx} className="bg-blue-50 border border-blue-200 rounded p-2 text-xs">
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <p className="font-medium text-blue-900">{item.chemical?.name || 'Unknown'}</p>
                                <p className="text-blue-700">{item.quantity_received} {item.unit_of_measure}</p>
                              </div>
                              <span className="text-blue-600 text-right whitespace-nowrap">{item.chemical?.chemical_code}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {inspection.notes && (
                    <p className="text-sm text-muted-foreground bg-muted/50 rounded p-2">
                      <strong>Notes:</strong> {inspection.notes}
                    </p>
                  )}

                  {/* Progress */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Confirmation Progress ({progress.done}/{progress.total})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {REQUIRED_DEPARTMENTS.map(dept => {
                        const done = progress.confirmed.includes(dept)
                        const isMe = dept === myDepartment
                        return (
                          <span
                            key={dept}
                            className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium ${
                              done
                                ? 'bg-green-100 text-green-800 border-green-300'
                                : isMe
                                ? 'bg-amber-100 text-amber-800 border-amber-400 animate-pulse'
                                : 'bg-muted text-muted-foreground border-border'
                            }`}
                          >
                            {done && <CheckCircle2 className="h-3 w-3" />}
                            {dept}
                            {isMe && !done && ' (You)'}
                          </span>
                        )
                      })}
                    </div>
                  </div>

                  <Button
                    onClick={() => handleOpenConfirm(inspection)}
                    className="w-full gap-2 bg-primary hover:bg-primary/90"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    Confirm {myDepartment} Inspection
                  </Button>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {/* Already Confirmed */}
      {confirmedByMe.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            Confirmed by You
          </h3>
          {confirmedByMe.map(inspection => {
            const progress = getConfirmationProgress(inspection)
            return (
              <Card key={inspection.id} className="border-green-200 bg-green-50/30">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="font-medium text-sm">{inspection.request_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(inspection.created_at).toLocaleDateString('en-GB', {
                          day: 'numeric', month: 'short', year: 'numeric',
                        })}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        inspection.status === 'completed'
                          ? 'border-green-500 text-green-700 bg-green-50'
                          : 'border-blue-400 text-blue-700 bg-blue-50'
                      }
                    >
                      {inspection.status === 'completed' ? 'All Confirmed' : 'In Progress'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {REQUIRED_DEPARTMENTS.map(dept => {
                      const done = progress.confirmed.includes(dept)
                      return (
                        <span
                          key={dept}
                          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${
                            done
                              ? 'bg-green-100 text-green-800 border-green-300'
                              : 'bg-muted text-muted-foreground border-border'
                          }`}
                        >
                          {done && <CheckCircle2 className="h-2.5 w-2.5" />}
                          {dept}
                        </span>
                      )
                    })}
                  </div>
                  {inspection.status === 'completed' && (
                    <p className="text-xs text-green-700 mt-2 font-medium">
                      All departments confirmed — batch cleared for staff issuance.
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Completed inspections not yet confirmed by me (already past) */}
      {completedInspections.filter(i => !hasMySelf(i)).length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-base text-muted-foreground">Previously Completed</h3>
          {completedInspections.filter(i => !hasMySelf(i)).map(inspection => (
            <Card key={inspection.id} className="opacity-70">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{inspection.request_number}</p>
                  <Badge variant="outline" className="border-green-400 text-green-700">
                    Completed
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirm Batch Inspection</DialogTitle>
            <DialogDescription>
              You are confirming as <strong>{myDepartment}</strong> Inspector for batch{' '}
              <strong>{selectedInspection?.batch_number || selectedInspection?.request_number}</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Batch Details */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded p-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Request #</p>
                <p className="font-medium">{selectedInspection?.request_number}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Batch #</p>
                <p className="font-medium">{selectedInspection?.batch_number || 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                <p className="font-medium">{new Date(selectedInspection?.created_at).toLocaleDateString('en-GB')}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Status</p>
                <p className="font-medium capitalize">{selectedInspection?.status}</p>
              </div>
            </div>

            {/* Supplier Information */}
            {selectedInspection?.supplier && (
              <div className="border rounded p-3">
                <p className="font-medium text-sm mb-2">Supplier</p>
                <div className="space-y-1 text-sm">
                  <p><strong>{selectedInspection.supplier.name}</strong></p>
                  <p>Contact: {selectedInspection.supplier.contact_person}</p>
                  <p>Phone: {selectedInspection.supplier.phone}</p>
                  <p>Email: {selectedInspection.supplier.email}</p>
                </div>
              </div>
            )}

            {/* Chemicals to Inspect */}
            {selectedInspection?.inspection_items && selectedInspection.inspection_items.length > 0 && (
              <div className="border rounded p-3">
                <p className="font-medium text-sm mb-2">Chemicals in This Batch ({selectedInspection.inspection_items.length})</p>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedInspection.inspection_items.map((item: any, idx: number) => (
                    <div key={idx} className="bg-blue-50 border border-blue-200 rounded p-2">
                      <div className="flex justify-between items-start mb-1">
                        <div>
                          <p className="font-medium text-sm">{item.chemical?.name}</p>
                          <p className="text-xs text-muted-foreground">Code: {item.chemical?.chemical_code}</p>
                        </div>
                        <span className="text-sm font-medium whitespace-nowrap">{item.quantity_received} {item.unit_of_measure}</span>
                      </div>
                      {item.inspection_notes && (
                        <p className="text-xs text-muted-foreground italic">Note: {item.inspection_notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inspection Instructions */}
            {selectedInspection?.notes && (
              <div className="bg-amber-50 border border-amber-200 rounded p-3">
                <p className="font-medium text-sm mb-1">Inspection Notes</p>
                <p className="text-sm text-amber-900">{selectedInspection.notes}</p>
              </div>
            )}

            {/* Confirmation Progress */}
            <div className="border rounded p-3">
              <p className="font-medium text-sm mb-2">Confirmation Progress</p>
              <div className="flex flex-wrap gap-2">
                {REQUIRED_DEPARTMENTS.map(dept => {
                  const confirmations = selectedInspection?.inspection_confirmations || []
                  const done = confirmations.some((c: any) => c.department === dept)
                  return (
                    <span
                      key={dept}
                      className={`inline-flex items-center gap-1 text-xs px-3 py-1 rounded-full border font-medium ${
                        done
                          ? 'bg-green-100 text-green-800 border-green-300'
                          : 'bg-muted text-muted-foreground border-border'
                      }`}
                    >
                      {done && <CheckCircle2 className="h-3 w-3" />}
                      {dept}
                    </span>
                  )
                })}
              </div>
            </div>

            {/* Remarks Input */}
            <div className="space-y-2">
              <Label htmlFor="remarks">Remarks (optional)</Label>
              <Textarea
                id="remarks"
                placeholder="Add any observations, defects found, or notes from your inspection..."
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                rows={4}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={isSubmitting} className="gap-2">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
