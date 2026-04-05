'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react'
import { inspectionToasts, systemToasts } from '@/components/sleek-toast-notifications'
import { ResearchStaffBatchView } from '@/components/research-staff-batch-view'
import { BatchConfirmationDialog } from '@/components/batch-confirmation-dialog'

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
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedInspection, setSelectedInspection] = useState<any>(null)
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
            return { 
              ...inspection, 
              inspection_confirmations: confirmations 
            }
          }
        } catch (err) {
          console.error('[v0] Failed to fetch confirmations for inspection', inspection.id, err)
        }
        return { ...inspection, inspection_confirmations: [] }
      }))
      
      setInspections(enrichedData || [])
    } catch (err) {
      console.error('[v0] Failed to load inspections:', err)
      systemToasts.error('Failed to load inspection requests')
    } finally {
      setIsLoading(false)
    }
  }

  const myDepartment = user?.user_roles?.name ? roleToDepartmentMap[user.user_roles.name] : undefined

  // Check if user is a valid inspection team member
  const isValidInspector = myDepartment && REQUIRED_DEPARTMENTS.includes(myDepartment)

  const hasDepartmentConfirmed = (inspection: any) => {
    const confirmations = inspection.inspection_confirmations || []
    return confirmations.some((c: any) => c.department === myDepartment && c.confirmed_at && !c.rejection_reason)
  }

  const hasDepartmentRejected = (inspection: any) => {
    const confirmations = inspection.inspection_confirmations || []
    return confirmations.some((c: any) => c.department === myDepartment && c.rejection_reason)
  }

  const isPendingMyConfirmation = (inspection: any) => {
    if (inspection.status !== 'pending') return false
    if (!isValidInspector) return false
    return !hasDepartmentConfirmed(inspection) && !hasDepartmentRejected(inspection)
  }

  const pendingForMe = inspections.filter(isPendingMyConfirmation)
  const confirmedByMe = inspections.filter(i => hasDepartmentConfirmed(i))
  const rejectedByMe = inspections.filter(i => hasDepartmentRejected(i))
  const completedInspections = inspections.filter(i => i.status === 'completed')

  const handleOpenConfirm = (inspection: any) => {
    setSelectedInspection(inspection)
    setIsDialogOpen(true)
  }

  const handleConfirmed = () => {
    // Refresh data after confirmation or rejection
    fetchInspections()
  }

  const getConfirmationProgress = (inspection: any) => {
    const confirmations = inspection.inspection_confirmations || []
    const confirmed = confirmations.filter((c: any) => c.confirmed_at && !c.rejection_reason).map((c: any) => c.department)
    const rejected = confirmations.filter((c: any) => c.rejection_reason).map((c: any) => c.department)
    
    return {
      confirmed,
      rejected,
      pending: REQUIRED_DEPARTMENTS.filter(d => !confirmed.includes(d) && !rejected.includes(d)),
      total: REQUIRED_DEPARTMENTS.length,
      done: confirmed.length,
      rejectedCount: rejected.length,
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
    // Research Staff get their own preparation rate & confirmation view
    if (user?.user_roles?.name === 'Research Staff' || user?.user_roles?.name === 'Research') {
      return <ResearchStaffBatchView />
    }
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
          items are qualified for use. If any department rejects, the entire batch is rejected. Only after all four confirmations will the batch be released for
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
                  {/* Request Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Request #</p>
                      <p className="font-medium">{inspection.request_number}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                      <p className="font-medium">{new Date(inspection.created_at).toLocaleDateString('en-GB')}</p>
                    </div>
                  </div>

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
                        const isConfirmed = progress.confirmed.includes(dept)
                        const isRejected = progress.rejected.includes(dept)
                        const isMe = dept === myDepartment
                        return (
                          <span
                            key={dept}
                            className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium ${
                              isConfirmed
                                ? 'bg-green-100 text-green-800 border-green-300'
                                : isRejected
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : isMe
                                ? 'bg-amber-100 text-amber-800 border-amber-400 animate-pulse'
                                : 'bg-muted text-muted-foreground border-border'
                            }`}
                          >
                            {isConfirmed && <CheckCircle2 className="h-3 w-3" />}
                            {isRejected && <X className="h-3 w-3" />}
                            {dept}
                          </span>
                        )
                      })}
                    </div>
                  </div>

                  {/* Action Button */}
                  <Button
                    onClick={() => handleOpenConfirm(inspection)}
                    className="w-full"
                  >
                    Review & Confirm
                  </Button>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {/* Confirmed By Me */}
      {confirmedByMe.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            Confirmed by You
            <Badge className="bg-green-100 text-green-800 border-green-300 border">
              {confirmedByMe.length}
            </Badge>
          </h3>

          <div className="grid gap-3">
            {confirmedByMe.map(inspection => {
              const progress = getConfirmationProgress(inspection)
              const allOthersConfirmed = REQUIRED_DEPARTMENTS.every(d => 
                d === myDepartment || progress.confirmed.includes(d) || progress.rejected.includes(d)
              )
              
              return (
                <Card key={inspection.id} className="border-green-200 bg-green-50/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                        <CardDescription>
                          {inspection.status === 'completed' ? 'Batch released' : 'Awaiting other departments'}
                        </CardDescription>
                      </div>
                      <Badge 
                        className={
                          inspection.status === 'completed' 
                            ? 'bg-green-600 text-white' 
                            : 'bg-blue-100 text-blue-800 border-blue-300 border'
                        }
                      >
                        {inspection.status === 'completed' ? 'Released' : 'In Progress'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase">Confirmed</p>
                        <p className="font-medium">{progress.done}/{progress.total} departments</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase">Status</p>
                        <p className="font-medium capitalize">{inspection.status}</p>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-2">
                      {REQUIRED_DEPARTMENTS.map(dept => {
                        const isConfirmed = progress.confirmed.includes(dept)
                        const isRejected = progress.rejected.includes(dept)
                        
                        return (
                          <span
                            key={dept}
                            className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${
                              isConfirmed
                                ? 'bg-green-100 text-green-800 border-green-300'
                                : isRejected
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : 'bg-muted text-muted-foreground border-border'
                            }`}
                          >
                            {isConfirmed && <CheckCircle2 className="h-3 w-3" />}
                            {isRejected && <X className="h-3 w-3" />}
                            {dept}
                          </span>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* Rejected By Me */}
      {rejectedByMe.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <X className="h-4 w-4 text-red-600" />
            Rejected by You
            <Badge className="bg-red-100 text-red-800 border-red-300 border">
              {rejectedByMe.length}
            </Badge>
          </h3>

          <div className="grid gap-3">
            {rejectedByMe.map(inspection => {
              const confirmations = inspection.inspection_confirmations || []
              const myRejection = confirmations.find((c: any) => c.department === myDepartment && c.rejection_reason)
              
              return (
                <Card key={inspection.id} className="border-red-200 bg-red-50/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                        <CardDescription>
                          Rejected on {myRejection?.rejection_submitted_at ? new Date(myRejection.rejection_submitted_at).toLocaleDateString('en-GB') : 'Unknown date'}
                        </CardDescription>
                      </div>
                      <Badge variant="destructive">Rejected</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    {myRejection?.rejection_reason && (
                      <Alert variant="destructive" className="bg-red-50 border-red-200">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription className="text-red-800">
                          <strong>Your Rejection Reason:</strong> {myRejection.rejection_reason}
                        </AlertDescription>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* Completed Inspections */}
      {completedInspections.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            Completed & Released
            <Badge className="bg-green-100 text-green-800 border-green-300 border">
              {completedInspections.length}
            </Badge>
          </h3>

          <div className="grid gap-3">
            {completedInspections.map(inspection => (
              <Card key={inspection.id} className="border-green-200 bg-green-50/30">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                    <Badge className="bg-green-600 text-white">Completed</Badge>
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <BatchConfirmationDialog
        inspection={selectedInspection}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        department={myDepartment || ''}
        onConfirmed={handleConfirmed}
      />
    </div>
  )
}

export function InspectionTeamConfirmation() {
  const router = useRouter()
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
            // Extract confirmed department names from confirmations
            const confirmedDepts = confirmations.map((c: any) => c.department)
            return { 
              ...inspection, 
              confirmed_departments: confirmedDepts,
              inspection_confirmations: confirmations 
            }
          }
        } catch (err) {
          console.error('[v0] Failed to fetch confirmations for inspection', inspection.id, err)
        }
        return { ...inspection, confirmed_departments: [] }
      }))
      
      setInspections(enrichedData || [])
    } catch (err) {
      console.error('[v0] Failed to load inspections:', err)
      systemToasts.error('Failed to load inspection requests')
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
      console.log('[v0] Confirming inspection:', selectedInspection.id, 'Department:', myDepartment, 'User:', user.id)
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
      console.log('[v0] Confirmation response:', result, 'Status:', res.status)
      if (!res.ok) throw new Error(result.error || 'Failed to confirm')

      inspectionToasts.confirmed(myDepartment)
      setIsDialogOpen(false)
      fetchInspections()
    } catch (err: any) {
      console.error('[v0] Confirmation error:', err)
      systemToasts.error('Confirmation Failed', err.message || 'Failed to submit confirmation')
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
    // Research Staff get their own preparation rate & confirmation view
    if (user?.user_roles?.name === 'Research Staff' || user?.user_roles?.name === 'Research') {
      return <ResearchStaffBatchView />
    }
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
                  {/* Request Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Request #</p>
                      <p className="font-medium">{inspection.request_number}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                      <p className="font-medium">{new Date(inspection.created_at).toLocaleDateString('en-GB')}</p>
                    </div>
                  </div>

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
              <Card key={inspection.id} className="border-green-200 bg-green-50/30 hover:shadow-lg transition-all cursor-pointer">
                <CardContent className="pt-4 pb-4" onClick={() => router.push(`/batch-inspection/${inspection.id}`)}>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="font-medium text-sm">{inspection.request_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(inspection.created_at).toLocaleDateString('en-GB', {
                          day: 'numeric', month: 'short', year: 'numeric',
                        })}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          router.push(`/batch-inspection/${inspection.id}`)
                        }}
                        className="gap-1"
                      >
                        <Eye className="h-4 w-4" />
                        View
                      </Button>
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
              You are confirming as <strong>{myDepartment}</strong> Inspector for inspection request{' '}
              <strong>{selectedInspection?.request_number}</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Inspection Request Details */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded p-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Request #</p>
                <p className="font-medium">{selectedInspection?.request_number}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                <p className="font-medium">{new Date(selectedInspection?.created_at).toLocaleDateString('en-GB')}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-medium text-muted-foreground uppercase">Status</p>
                <p className="font-medium capitalize">{selectedInspection?.status}</p>
              </div>
            </div>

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
