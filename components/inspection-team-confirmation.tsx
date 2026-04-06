'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CheckCircle2, Clock, Loader2, AlertTriangle, Info, X } from 'lucide-react'
import { BatchConfirmationDialog } from '@/components/batch-confirmation-dialog'
import { ResearchStaffBatchView } from '@/components/research-staff-batch-view'

const REQUIRED_DEPARTMENTS = ['Audit', 'Procurement', 'Security', 'User Department']

const ROLE_TO_DEPT: Record<string, string> = {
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
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('pending')

  useEffect(() => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch {}
  }, [])

  const fetchInspections = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/inspections/list')
      if (!res.ok) throw new Error('Failed')
      const data = await res.json()

      const enriched = await Promise.all(
        (data || []).map(async (inspection: any) => {
          try {
            const r = await fetch(`/api/inspections/${inspection.id}/confirmations`)
            if (r.ok) {
              const confirmations = await r.json()
              return { ...inspection, inspection_confirmations: confirmations }
            }
          } catch {}
          return { ...inspection, inspection_confirmations: [] }
        })
      )

      setInspections(enriched)
    } catch {
      // silent — user sees empty state
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) fetchInspections()
    
    // Auto-refresh every 30 seconds for inspectors to see new batches
    const interval = setInterval(() => {
      if (user?.user_roles?.name) {
        console.log('[v0] Auto-refreshing inspection list for inspector')
        fetchInspections()
      }
    }, 30000)
    
    return () => clearInterval(interval)
  }, [user, fetchInspections])

  const myDept = user?.user_roles?.name ? ROLE_TO_DEPT[user.user_roles.name] : undefined
  const isValidInspector = !!myDept && REQUIRED_DEPARTMENTS.includes(myDept)

  const getProgress = (inspection: any) => {
    const confs = inspection.inspection_confirmations || []
    const confirmed = confs.filter((c: any) => c.confirmed_at && !c.rejection_reason).map((c: any) => c.department)
    const rejected = confs.filter((c: any) => c.rejection_reason).map((c: any) => c.department)
    return { confirmed, rejected }
  }

  const myConfirmed = (i: any) => getProgress(i).confirmed.includes(myDept!)
  const myRejected = (i: any) => getProgress(i).rejected.includes(myDept!)
  const awaitingMe = (i: any) => i.status === 'pending' && isValidInspector && !myConfirmed(i) && !myRejected(i)

  const pending = inspections.filter(awaitingMe)
  const confirmed = inspections.filter(i => myConfirmed(i))
  const rejected = inspections.filter(i => myRejected(i))
  const completed = inspections.filter(i => i.status === 'completed' && !myConfirmed(i))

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
    if (user?.user_roles?.name === 'Research Staff' || user?.user_roles?.name === 'Research') {
      return <ResearchStaffBatchView />
    }
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Your role ({user?.user_roles?.name || 'Unknown'}) is not part of the inspection team.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Batch Inspection Confirmation</h2>
        <p className="text-sm text-muted-foreground mt-1">
          You are confirming as: <strong>{myDept}</strong> Inspector
        </p>
      </div>

      <Alert className="border-primary/20 bg-primary/5">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm">
          All four departments (Audit, Procurement, Security, User Department) must individually confirm
          each batch receipt. If any department rejects, the batch is rejected. Once all four confirm,
          chemicals are released for staff issuance.
        </AlertDescription>
      </Alert>

      {/* Tabs for different inspection statuses */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="w-full grid grid-cols-3">
          <TabsTrigger value="pending" className="relative">
            <Clock className="h-4 w-4 mr-2" />
            Pending
            {pending.length > 0 && (
              <Badge className="ml-2 bg-amber-100 text-amber-800 border-amber-300 border">
                {pending.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="confirmed" className="relative">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Confirmed
            {confirmed.length > 0 && (
              <Badge className="ml-2 bg-green-100 text-green-800 border-green-300 border">
                {confirmed.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="rejected" className="relative">
            <X className="h-4 w-4 mr-2" />
            Rejected
            {rejected.length > 0 && (
              <Badge className="ml-2 bg-red-100 text-red-800 border-red-300 border">
                {rejected.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Pending Tab */}
        <TabsContent value="pending" className="space-y-3 mt-0">
          {pending.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                <Clock className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                No batch inspections pending your confirmation.
              </CardContent>
            </Card>
          ) : (
            pending.map(inspection => {
              const { confirmed: confDepts, rejected: rejDepts } = getProgress(inspection)
              return (
                <Card key={inspection.id} className="border-amber-200 bg-amber-50/30">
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

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Confirmation Progress ({confDepts.length}/{REQUIRED_DEPARTMENTS.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {REQUIRED_DEPARTMENTS.map(dept => {
                          const isConf = confDepts.includes(dept)
                          const isRej = rejDepts.includes(dept)
                          const isMe = dept === myDept
                          return (
                            <span
                              key={dept}
                              className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium ${
                                isConf
                                  ? 'bg-green-100 text-green-800 border-green-300'
                                  : isRej
                                  ? 'bg-red-100 text-red-800 border-red-300'
                                  : isMe
                                  ? 'bg-amber-100 text-amber-800 border-amber-400 animate-pulse'
                                  : 'bg-muted text-muted-foreground border-border'
                              }`}
                            >
                              {isConf && <CheckCircle2 className="h-3 w-3" />}
                              {isRej && <X className="h-3 w-3" />}
                              {dept}
                              {isMe && !isConf && !isRej && ' (You)'}
                            </span>
                          )
                        })}
                      </div>
                    </div>

                    <Button onClick={() => { setSelectedInspection(inspection); setIsDialogOpen(true) }} className="w-full">
                      Review &amp; Confirm
                    </Button>
                  </CardContent>
                </Card>
              )
            })
          )}
        </TabsContent>

        {/* Confirmed Tab */}
        <TabsContent value="confirmed" className="space-y-3 mt-0">
          {confirmed.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                No confirmed inspections yet.
              </CardContent>
            </Card>
          ) : (
            confirmed.map(inspection => {
              const { confirmed: confDepts, rejected: rejDepts } = getProgress(inspection)
              return (
                <Card key={inspection.id} className="border-green-200 bg-green-50/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                        <CardDescription>
                          {inspection.status === 'completed' ? 'All departments confirmed — batch released' : 'Awaiting other departments'}
                        </CardDescription>
                      </div>
                      <Badge className={inspection.status === 'completed' ? 'bg-green-600 text-white' : 'bg-blue-100 text-blue-800 border-blue-300 border'}>
                        {inspection.status === 'completed' ? 'Released' : 'In Progress'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-2">
                      {REQUIRED_DEPARTMENTS.map(dept => {
                        const isConf = confDepts.includes(dept)
                        const isRej = rejDepts.includes(dept)
                        return (
                          <span
                            key={dept}
                            className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${
                              isConf ? 'bg-green-100 text-green-800 border-green-300'
                              : isRej ? 'bg-red-100 text-red-800 border-red-300'
                              : 'bg-muted text-muted-foreground border-border'
                            }`}
                          >
                            {isConf && <CheckCircle2 className="h-3 w-3" />}
                            {isRej && <X className="h-3 w-3" />}
                            {dept}
                          </span>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )
            })
          )}
        </TabsContent>

        {/* Rejected Tab */}
        <TabsContent value="rejected" className="space-y-3 mt-0">
          {rejected.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                <AlertTriangle className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                No rejected inspections.
              </CardContent>
            </Card>
          ) : (
            rejected.map(inspection => {
              const myRejectionRecord = (inspection.inspection_confirmations || []).find(
                (c: any) => c.department === myDept && c.rejection_reason
              )
              return (
                <Card key={inspection.id} className="border-red-200 bg-red-50/30">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-base">{inspection.request_number}</CardTitle>
                        <CardDescription>
                          {myRejectionRecord?.rejection_submitted_at
                            ? `Rejected on ${new Date(myRejectionRecord.rejection_submitted_at).toLocaleDateString('en-GB')}`
                            : 'Rejected'}
                        </CardDescription>
                      </div>
                      <Badge variant="destructive">Rejected</Badge>
                    </div>
                  </CardHeader>
                  {myRejectionRecord?.rejection_reason && (
                    <CardContent>
                      <Alert variant="destructive" className="bg-red-50 border-red-200">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription className="text-red-800">
                          <strong>Rejection Reason:</strong> {myRejectionRecord.rejection_reason}
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  )}
                </Card>
              )
            })
          )}
        </TabsContent>
      </Tabs>

  useEffect(() => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch {}
  }, [])

  const fetchInspections = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch('/api/inspections/list')
      if (!res.ok) throw new Error('Failed')
      const data = await res.json()

      const enriched = await Promise.all(
        (data || []).map(async (inspection: any) => {
          try {
            const r = await fetch(`/api/inspections/${inspection.id}/confirmations`)
            if (r.ok) {
              const confirmations = await r.json()
              return { ...inspection, inspection_confirmations: confirmations }
            }
          } catch {}
          return { ...inspection, inspection_confirmations: [] }
        })
      )

      setInspections(enriched)
    } catch {
      // silent — user sees empty state
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) fetchInspections()
    
    // Auto-refresh every 30 seconds for inspectors to see new batches
    const interval = setInterval(() => {
      if (user?.user_roles?.name) {
        console.log('[v0] Auto-refreshing inspection list for inspector')
        fetchInspections()
      }
    }, 30000)
    
    return () => clearInterval(interval)
  }, [user, fetchInspections])

  const myDept = user?.user_roles?.name ? ROLE_TO_DEPT[user.user_roles.name] : undefined
  const isValidInspector = !!myDept && REQUIRED_DEPARTMENTS.includes(myDept)

  const getProgress = (inspection: any) => {
    const confs = inspection.inspection_confirmations || []
    const confirmed = confs.filter((c: any) => c.confirmed_at && !c.rejection_reason).map((c: any) => c.department)
    const rejected = confs.filter((c: any) => c.rejection_reason).map((c: any) => c.department)
    return { confirmed, rejected }
  }

  const myConfirmed = (i: any) => getProgress(i).confirmed.includes(myDept!)
  const myRejected = (i: any) => getProgress(i).rejected.includes(myDept!)
  const awaitingMe = (i: any) => i.status === 'pending' && isValidInspector && !myConfirmed(i) && !myRejected(i)

  const pending = inspections.filter(awaitingMe)
  const confirmed = inspections.filter(i => myConfirmed(i))
  const rejected = inspections.filter(i => myRejected(i))
  const completed = inspections.filter(i => i.status === 'completed' && !myConfirmed(i))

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
    if (user?.user_roles?.name === 'Research Staff' || user?.user_roles?.name === 'Research') {
      return <ResearchStaffBatchView />
    }
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Your role ({user?.user_roles?.name || 'Unknown'}) is not part of the inspection team.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Batch Inspection Confirmation</h2>
        <p className="text-sm text-muted-foreground mt-1">
          You are confirming as: <strong>{myDept}</strong> Inspector
        </p>
      </div>

      <Alert className="border-primary/20 bg-primary/5">
        <Info className="h-4 w-4 text-primary" />
        <AlertDescription className="text-sm">
          All four departments (Audit, Procurement, Security, User Department) must individually confirm
          each batch receipt. If any department rejects, the batch is rejected. Once all four confirm,
          chemicals are released for staff issuance.
        </AlertDescription>
      </Alert>

      </Tabs>

      {/* Dialog for confirmation */}
      {selectedInspection && isDialogOpen && (
        <BatchConfirmationDialog
          inspection={selectedInspection}
          isOpen={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          onConfirmationComplete={() => {
            setIsDialogOpen(false)
            setSelectedInspection(null)
            fetchInspections()
          }}
          userDepartment={myDept || ''}
        />
      )}
    </div>
  )
}
