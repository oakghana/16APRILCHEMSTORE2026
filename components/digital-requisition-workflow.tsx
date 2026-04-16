'use client'

// Cache bust timestamp: 2026-03-31T10:00:00Z - Inter-transfer workflow v4
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CheckCircle2, AlertTriangle, Loader2, Plus, FileText, ArrowRight, Clock, User, AlertCircle, TrendingUp } from 'lucide-react'
import { requisitionToasts, systemToasts } from '@/components/sleek-toast-notifications'
import { detectApprovalBottleneck, formatBottleneckMessage, getPendingApprovers } from '@/utils/approval-bottleneck'
import { PaginationControls } from '@/components/pagination-controls'
import { RequestApprovalFlow } from '@/components/request-approval-flow'

interface RequisitionItem {
  chemical_id: number
  quantity_required: number
  works_order_number?: string
  description?: string
}

interface ApprovalStep {
  step: number
  role: string
  approver_name: string | null
  status: 'Pending' | 'Approved' | 'Rejected'
  remarks: string | null
  approved_at: string | null
}

interface Requisition {
  id: number
  requisition_number: string
  requester_id: number
  requester_location_id: number
  department: string
  purpose: string
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Issued'
  created_at: string
  updated_at: string
  items?: RequisitionItem[]
  approval_steps?: ApprovalStep[]
}

export function DigitalRequisitionWorkflow() {
  const supabase = createClient()
  const [requisitions, setRequisitions] = useState<Requisition[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [chemicals, setChemicals] = useState<any[]>([])
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  const [newRequisition, setNewRequisition] = useState({
    department: '',
    purpose: '',
    items: [] as RequisitionItem[],
  })

  const [approvalRemarks, setApprovalRemarks] = useState('')
  const [editableItems, setEditableItems] = useState<Map<number, { quantity_figures: number; amount_ghc: number; edit_reason: string }>>(new Map())
  const [isEditingItems, setIsEditingItems] = useState(false)
  // Live stock from the issuing store (target_store_id / HO-Nsawam Stores)
  // keyed by chemical_id so the approval table always shows current source-store stock
  const [liveSourceStock, setLiveSourceStock] = useState<Record<number, number>>({})

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Initial load on component mount
  useEffect(function initEffect() {
    fetchUser()
    fetchRequisitions()
    fetchChemicals()
  }, [])

  // Re-fetch requisitions every 2 minutes to catch status updates
  useEffect(function autoRefreshEffect() {
    const timerId = setInterval(fetchRequisitions, 2 * 60 * 1000)
    return function cleanupRefresh() {
      clearInterval(timerId)
    }
  }, [])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch (error) {
      console.error('Error fetching user:', error)
    }
  }

  const fetchRequisitions = async () => {
    try {
      setIsLoading(true)

      let currentUser: any = null
      try {
        const stored = localStorage.getItem('qcc_user')
        if (stored) currentUser = JSON.parse(stored)
      } catch {}

      if (!currentUser?.id) {
        setRequisitions([])
        return
      }

      // Use workflow-all API to get ALL requisitions (not role-filtered)
      // This provides a complete view of the approval workflow status
      const res = await fetch('/api/requisitions/workflow-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          locationId: currentUser.location_id,
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to fetch requisitions')
      setRequisitions(json.requisitions || [])
    } catch (error) {
      console.error('Error fetching requisitions:', error)
      systemToasts.error('Failed to load requisitions')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchChemicals = async () => {
    try {
      const { data, error } = await supabase
        .from('chemicals')
        .select('id, name')
        .eq('active', true)

      if (error) throw error
      setChemicals(data || [])
    } catch (error) {
      console.error('Error fetching chemicals:', error)
    }
  }

  const handleCreateRequisition = async () => {
    if (!user || newRequisition.items.length === 0) {
      systemToasts.error('Validation Required', 'Please add at least one item to the requisition')
      return
    }

    try {
      setIsSubmitting(true)

      // Generate requisition number
      const timestamp = Date.now()
      const requisitionNumber = `REQ-${timestamp}`

      // Create requisition
      const { data: reqData, error: reqError } = await supabase
        .from('chemical_requisitions')
        .insert({
          requisition_number: requisitionNumber,
          requested_by: user.id,
          location_id: user.location_id,
          department: newRequisition.department,
          purpose: newRequisition.purpose,
          status: 'Submitted',
        })
        .select()
        .single()

      if (reqError) throw reqError

      // Create approval workflow
      await supabase
        .from('approval_workflows')
        .insert({
          requisition_id: reqData.id,
          current_step: 1,
          current_approver_role: 'Regional Manager',
          status: 'Pending',
        })

      requisitionToasts.pending(requisitionNumber, newRequisition.department || 'ITD')
      setNewRequisition({ department: '', purpose: '', items: [] })
      setIsDialogOpen(false)
      fetchRequisitions()
    } catch (error) {
      console.error('Error creating requisition:', error)
      systemToasts.error('Creation Failed', 'Failed to create requisition')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleApproveRequisition = async (requisitionId: number, approve: boolean) => {
    try {
      setIsSubmitting(true)

      // Use server-side API route to bypass RLS
      const res = await fetch('/api/requisitions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requisitionId,
          approve,
          userId: user?.id,
          roleName: user?.user_roles?.name,
          remarks: approvalRemarks,
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to process approval')

      approve 
        ? requisitionToasts.approved(selectedRequisition?.id || 'N/A', user?.full_name || 'System')
        : requisitionToasts.rejected(selectedRequisition?.id || 'N/A', approvalRemarks || 'Rejected')
      setApprovalRemarks('')
      setSelectedRequisition(null)
      fetchRequisitions()
    } catch (error: any) {
      console.error('Error processing approval:', error)
      systemToasts.error('Approval Processing Failed', error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const statusLower = (status || '').toLowerCase()
    const statusConfig: Record<string, string> = {
      'draft': 'bg-gray-100 text-gray-800',
      'submitted': 'bg-blue-100 text-blue-800',
      'pending': 'bg-yellow-100 text-yellow-800',
      'approved': 'bg-green-100 text-green-800',
      'rejected': 'bg-red-100 text-red-800',
      'issued': 'bg-purple-100 text-purple-800',
    }
    return <Badge className={statusConfig[statusLower] || 'bg-gray-100'}>{status || 'Unknown'}</Badge>
  }

  const getPaginatedData = (data: Requisition[]) => {
    const totalPages = Math.ceil(data.length / itemsPerPage)
    const startIdx = (currentPage - 1) * itemsPerPage
    const endIdx = startIdx + itemsPerPage
    const paginatedData = data.slice(startIdx, endIdx)
    
    return { paginatedData, totalPages, startIdx, endIdx }
  }

  // Determine the workflow chain for the current user based on role + location type
  const getUserWorkflowType = (): 'regional' | 'district' | 'ho_accounts' | 'ho_standard' => {
    const roleName = user?.user_roles?.name || ''
    const locType = ((user as any)?.qcc_locations?.type || (user as any)?.location_type || '').toLowerCase().trim()
    const dept = ((user as any)?.department || '').toLowerCase()
    const isAccountsDept = dept === 'accounts' || dept === 'finance' || dept === 'accounts department'
    const isHOCSK = roleName === 'Head Office Central Stores Keeper'

    const isRegionalRole = ['Regional Manager', 'Regional Store Keeper', 'Regional Staff'].includes(roleName)
    const isRegionalLoc = locType === 'region' || locType === 'regional' || locType.includes('region')

    const isDistrictRole = ['District Officer', 'District Store Keeper', 'District Staff', 'Zonal Officer', 'Zonal Head'].includes(roleName)
    const isDistrictLoc = locType === 'district' || locType.includes('district') || locType.includes('zonal') || locType.includes('zone')

    if (isRegionalRole || isRegionalLoc) return 'regional'
    if (isDistrictRole || isDistrictLoc) return 'district'
    if (isAccountsDept || isHOCSK) return 'ho_accounts'
    return 'ho_standard'
  }

  const getApprovalFlow = () => {
    const wfType = getUserWorkflowType()
    if (wfType === 'regional') {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'Regional Manager', icon: '2' },
        { step: 3, role: 'Regional Store Keeper', icon: '3' },
        { step: 4, role: 'Staff Confirmation', icon: '4' },
      ]
    } else if (wfType === 'district') {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'District Officer / Zonal Officer / Regional Manager', icon: '2' },
        { step: 3, role: 'District / Zonal Issuance', icon: '3' },
      ]
    } else if (wfType === 'ho_accounts') {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'HO Executive', icon: '2' },
        { step: 3, role: 'HO Account Head', icon: '3' },
        { step: 4, role: 'HO Central SK', icon: '4' },
      ]
    } else {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'HO Head of Dept', icon: '2' },
        { step: 3, role: 'HO Executive', icon: '3' },
        { step: 4, role: 'HO Account Head', icon: '4' },
        { step: 5, role: 'HO Central SK', icon: '5' },
      ]
    }
  }

  const getApprovalSubtitle = () => {
    const wfType = getUserWorkflowType()
    if (wfType === 'regional') return 'Regional Manager → Regional Store Keeper → Staff Confirmation'
    if (wfType === 'district') return 'District/Zonal/Regional Approval → District/Zonal Issuance'
    if (wfType === 'ho_accounts') return 'HO Executive → Account Head → HO Central SK'
    return 'HOD → HO Executive → Account Head → HO Central SK'
  }

  // Determine next approver for a requisition based on the correct workflow chain
  const getNextApprover = (req: any) => {
    const status = (req.status || '').toLowerCase()
    if (status === 'rejected' || status === 'issued' || status === 'inactive') return null

    const requesterRole = req.requester?.user_roles?.name || ''
    const locType = (req.location?.type || req.location_type || '').toLowerCase().trim()

    // Detect regional requisition: requester is regional staff/RM/RSK or location type contains "region"
    const isRegional =
      requesterRole === 'Regional Store Keeper' ||
      requesterRole === 'Regional Staff' ||
      requesterRole === 'Regional Manager' ||
      locType === 'region' ||
      locType === 'regional' ||
      locType.includes('region')

    // Detect district/zonal requisition: requester is district/zonal staff or location type contains district/zonal markers
    const isDistrict =
      requesterRole === 'District Officer' ||
      requesterRole === 'District Store Keeper' ||
      requesterRole === 'District Staff' ||
      requesterRole === 'Zonal Officer' ||
      requesterRole === 'Zonal Head' ||
      locType === 'district' ||
      locType.includes('district') ||
      locType.includes('zonal') ||
      locType.includes('zone')

    if (isRegional) {
      if (!req.regional_manager_id && status === 'pending') return { role: 'Regional Manager', field: 'regional_manager_id' }
      if (status === 'regional_approved') return { role: 'Regional Store Keeper', field: 'regional_store_keeper_id' }
      if (status === 'issued') return { role: 'Requesting Staff Confirmation', field: 'status' }
      return null
    }

    if (isDistrict) {
      if (status === 'pending') return { role: 'District Officer / Zonal Officer / Regional Manager', field: 'district_officer_id' }
      if (['district_approved', 'zonal_approved', 'regional_approved'].includes(status)) {
        return { role: 'District / Zonal Issuance', field: 'status' }
      }
      return null
    }

    // HO workflow: HOD → Executive → Account Head → Central Store Keeper
    if (!req.hod_id && !req.executive_id) {
      const reqDept = (req.department || '').toLowerCase()
      const isAccountsOrSK = reqDept === 'accounts' || reqDept === 'finance' || requesterRole === 'Head Office Central Stores Keeper'
      if (isAccountsOrSK) {
        return { role: 'Head Office Executive', field: 'executive_id' }
      }
      return { role: 'Head Office Head of Department', field: 'hod_id' }
    }
    if (req.hod_id && !req.executive_id) {
      return { role: 'Head Office Executive', field: 'executive_id' }
    }
    if (req.executive_id && !req.account_head_id) {
      return { role: 'Head Office Account Head', field: 'account_head_id' }
    }
    if (req.account_head_id) {
      return { role: 'Head Office Central Stores Keeper', field: 'central_store_keeper_id' }
    }
    return null
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  // Categorize requisitions
  const pendingReqs = requisitions.filter(r => {
    const s = (r.status || '').toLowerCase()
    return s === 'pending' || s === 'submitted'
  })
  // 'approved' = RM/DO/HO approved and awaiting issuance
  const approvedReqs = requisitions.filter(r => (r.status || '').toLowerCase() === 'approved')
  // 'inactive' = issued by RSK/DSK/HO Central SK; 'issued' kept for legacy records
  const issuedReqs = requisitions.filter(r => {
    const s = (r.status || '').toLowerCase()
    return s === 'issued' || s === 'inactive'
  })
  const rejectedReqs = requisitions.filter(r => (r.status || '').toLowerCase() === 'rejected')

  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-sm bg-gradient-to-r from-blue-50 to-cyan-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Digital Requisition Workflow
              </CardTitle>
              <CardDescription>
                {getApprovalSubtitle()}
              </CardDescription>
            </div>
            {user?.user_roles?.name !== "Head Office Executive" && user?.user_roles?.name !== "Head Office Account Head" && user?.user_roles?.name !== "Head Office Head of Department" && (
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Requisition
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create Chemical Requisition</DialogTitle>
                  <DialogDescription>
                    Submit a new chemical requisition for approval
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-6">
                  {/* Approval Flow Diagram */}
                  <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
                    {getApprovalFlow().map((step, idx) => (
                      <div key={step.step} className="flex items-center gap-2">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-medium">{step.icon}</div>
                          <span className="text-xs font-medium mt-1">{step.role}</span>
                        </div>
                        {idx < getApprovalFlow().length - 1 && (
                          <ArrowRight className="h-4 w-4 mx-2 text-muted-foreground" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Form Fields */}
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="department">Department</Label>
                      <Input
                        id="department"
                        placeholder="e.g., Weeding, Pest Control"
                        value={newRequisition.department}
                        onChange={(e) => setNewRequisition({ ...newRequisition, department: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="purpose">Purpose</Label>
                      <Textarea
                        id="purpose"
                        placeholder="Describe the purpose of this requisition..."
                        value={newRequisition.purpose}
                        onChange={(e) => setNewRequisition({ ...newRequisition, purpose: e.target.value })}
                        className="min-h-20"
                      />
                    </div>

                    <Alert>
                      <Clock className="h-4 w-4" />
                      <AlertDescription>
                        Items will be added in the next screen after creation
                      </AlertDescription>
                    </Alert>
                  </div>

                  <Button
                    onClick={handleCreateRequisition}
                    disabled={isSubmitting || !newRequisition.department || !newRequisition.purpose}
                    className="w-full"
                  >
                    {isSubmitting ? 'Creating...' : 'Create Requisition'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            )}
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="pending" className="w-full">
        <TabsList>
          <TabsTrigger value="pending">
            Pending ({pendingReqs.length})
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved ({approvedReqs.length})
          </TabsTrigger>
          <TabsTrigger value="issued">
            Issued ({issuedReqs.length})
          </TabsTrigger>
          <TabsTrigger value="rejected">
            Rejected ({rejectedReqs.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {pendingReqs.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No pending requisitions</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {pendingReqs.map((req: any) => {
                const nextApprover = getNextApprover(req)
                return (
                  <Card key={req.id} className="hover:shadow-md transition-shadow border">
                    <CardContent className="pt-5 space-y-4">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-base">{req.requisition_number}</h3>
                            {getStatusBadge(req.status)}
                          </div>
                          <p className="text-sm text-muted-foreground">{req.department}</p>
                        </div>
                        <p className="text-xs text-muted-foreground shrink-0">
                          {new Date(req.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      </div>

                      {/* Requester info */}
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Requester:</span>{' '}
                          <span className="font-medium">{req.requester?.full_name || 'Unknown'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Location:</span>{' '}
                          <span className="font-medium">{req.location?.name || 'Unknown'}</span>
                        </div>
                      </div>

                      {/* Next approver info */}
                      {nextApprover && (
                        <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-4 w-4 text-amber-600" />
                            <span className="text-sm font-medium text-amber-800">
                              Awaiting approval from: {nextApprover.role}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Stock Impact Warning */}
                          {req.requisition_items && req.requisition_items.length > 0 && (
                        <div className="space-y-2">
                          {req.requisition_items.some((item: any) => {
                            const current = liveSourceStock[item.chemical_id] ?? item.stock_on_hand ?? 0
                            const requested = item.quantity_figures || 0
                            const after = current - requested
                            return after < 5 || after < 0
                          }) && (
                            <Alert className="bg-red-50 border-red-200">
                              <TrendingUp className="h-4 w-4 text-red-600" />
                              <AlertDescription className="text-xs text-red-900">
                                Warning: Some items will have critically low stock after issuance
                              </AlertDescription>
                            </Alert>
                          )}
                        </div>
                      )}

                      {/* Purpose */}
                      {req.purpose && (
                        <div className="text-sm">
                          <span className="text-muted-foreground">Purpose:</span>{' '}
                          <span>{req.purpose}</span>
                        </div>
                      )}

                      {/* Items count */}
                      {req.requisition_items && req.requisition_items.length > 0 && (
                        <div className="text-sm text-muted-foreground">
                          {req.requisition_items.length} item(s) requested
                        </div>
                      )}

                      {/* Action buttons based on user role */}
                      {user?.user_roles?.name && (
                        <div className="flex gap-2 pt-2 border-t">
                          {/* Show approve/reject if this user is the next approver */}
                          {nextApprover && nextApprover.role === user.user_roles.name && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => handleApproveRequisition(req.id, true)}
                                disabled={isSubmitting}
                                className="bg-green-600 hover:bg-green-700"
                              >
                                <CheckCircle2 className="h-4 w-4 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleApproveRequisition(req.id, false)}
                                disabled={isSubmitting}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              setSelectedRequisition(req)
                              // Fetch live stock from the issuing store (target_store_id or HO-Nsawam)
                              try {
                                const sourceId = (req as any).target_store_id
                                if (sourceId && req.requisition_items?.length) {
                                  const chemIds = req.requisition_items.map((i: any) => i.chemical_id).filter(Boolean)
                                  const { data: stocks } = await supabase
                                    .from('chemical_stock')
                                    .select('chemical_id, current_stock')
                                    .eq('location_id', sourceId)
                                    .in('chemical_id', chemIds)
                                  if (stocks) {
                                    const map: Record<number, number> = {}
                                    stocks.forEach((s: any) => { map[s.chemical_id] = s.current_stock ?? 0 })
                                    setLiveSourceStock(map)
                                  }
                                }
                              } catch (_) {}
                            }}
                          >
                            View Details
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4">
          {approvedReqs.length === 0 ? (
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>No approved requisitions awaiting issuance</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {approvedReqs.map((req: any) => (
                <Card key={req.id} className="border border-green-200 bg-green-50/30">
                  <CardContent className="pt-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{req.requisition_number}</h3>
                          <Badge className="bg-green-600">Approved</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(req.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </p>
                    </div>

                    {/* Items with quantities */}
                    {req.requisition_items && req.requisition_items.length > 0 && (
                      <div className="border-t pt-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">Requested Items:</p>
                        <div className="grid gap-2">
                          {req.requisition_items.map((item: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-sm bg-white/50 p-2 rounded">
                              <span className="font-medium">{item.chemical?.name || item.description || 'Unknown Chemical'}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-xs bg-blue-100 text-blue-900 px-2 py-0.5 rounded">
                                  {item.quantity_required || item.quantity_figures} {item.chemical?.measurement_unit || 'units'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 pt-2 border-t text-xs font-medium">
                          <span className="text-muted-foreground">Total Items: </span>
                          <span>{req.requisition_items.length}</span>
                        </div>
                      </div>
                    )}
                    
                    {/* Approval trail */}
                    <div className="pt-3 border-t space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">Approval Trail:</p>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {req.regional_manager_id && (
                          <Badge variant="outline" className="bg-white">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            Regional Manager: {req.regional_manager_approver_name || 'Approved'}
                          </Badge>
                        )}
                        {req.district_officer_id && (
                          <Badge variant="outline" className="bg-white">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            District Officer: {req.district_officer_approver_name || 'Approved'}
                          </Badge>
                        )}
                        {req.hod_id && (
                          <Badge variant="outline" className="bg-white">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            HOD: {req.hod_approver_name || 'Approved'}
                          </Badge>
                        )}
                        {req.executive_id && (
                          <Badge variant="outline" className="bg-white">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            Executive: {req.executive_approver_name || 'Approved'}
                          </Badge>
                        )}
                        {req.account_head_id && (
                          <Badge variant="outline" className="bg-white">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            Account Head: {req.account_head_approver_name || 'Approved'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-amber-600 font-medium flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {req.regional_manager_id
                          ? 'Awaiting issuance by Regional Store Keeper'
                          : req.district_officer_id || req.zonal_officer_id
                          ? 'Awaiting local issuance by District/Zonal team'
                          : 'Awaiting issuance by Central Store Keeper'}
                      </p>
                    </div>
                    
                    {/* Requester and location */}
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Requester:</span>{' '}
                        <span className="font-medium">{req.requester?.full_name || req.requester_name || 'Unknown'}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Location:</span>{' '}
                        <span className="font-medium">{req.location?.name || req.location_name || 'Unknown'}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="issued" className="space-y-4">
          {issuedReqs.length === 0 ? (
            <Alert>
              <FileText className="h-4 w-4" />
              <AlertDescription>No issued requisitions</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {issuedReqs.map((req: any) => (
                <Card key={req.id} className="border">
                  <CardContent className="pt-5 space-y-3">
                    {/* Header row with number, status, and timestamp */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-base">{req.requisition_number}</h3>
                          {getStatusBadge(req.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <div className="text-xs text-muted-foreground shrink-0 text-right">
                        <p>{new Date(req.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                        <p className="text-xs font-mono">{new Date(req.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    </div>

                    {/* Requester info */}
                    <div className="grid grid-cols-2 gap-4 text-sm border-t pt-3">
                      <div>
                        <span className="text-muted-foreground">Requester:</span>{' '}
                        <span className="font-medium">{req.requester?.full_name || req.requester_name || 'Unknown'}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Location:</span>{' '}
                        <span className="font-medium">{req.location?.name || req.location_name || 'Unknown'}</span>
                      </div>
                    </div>

                    {/* Items with quantities */}
                    {req.requisition_items && req.requisition_items.length > 0 && (
                      <div className="border-t pt-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">Chemicals Issued ({req.requisition_items.length} item{req.requisition_items.length !== 1 ? 's' : ''}):</p>
                        <div className="grid gap-2">
                          {req.requisition_items.map((item: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-sm bg-gray-50 p-2 rounded">
                              <span className="font-medium">{item.chemical?.name || item.description || 'Unknown Chemical'}</span>
                              <span className="text-xs bg-green-100 text-green-900 px-2 py-0.5 rounded font-semibold">
                                {item.quantity_required || item.quantity_figures} {item.chemical?.measurement_unit || 'units'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Purpose if available */}
                    {req.purpose && (
                      <div className="text-sm border-t pt-3">
                        <span className="text-muted-foreground">Purpose:</span>{' '}
                        <span>{req.purpose}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-4">
          {rejectedReqs.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No rejected requisitions</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {rejectedReqs.map((req: any) => (
                <Card key={req.id} className="border border-red-200 bg-red-50/20">
                  <CardContent className="pt-5 space-y-3">
                    {/* Header row with number, status, and timestamp */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-base">{req.requisition_number}</h3>
                          {getStatusBadge(req.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <div className="text-xs text-muted-foreground shrink-0 text-right">
                        <p>{new Date(req.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                        <p className="text-xs font-mono">{new Date(req.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    </div>

                    {/* Requester info */}
                    <div className="grid grid-cols-2 gap-4 text-sm border-t pt-3">
                      <div>
                        <span className="text-muted-foreground">Requester:</span>{' '}
                        <span className="font-medium">{req.requester?.full_name || req.requester_name || 'Unknown'}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Location:</span>{' '}
                        <span className="font-medium">{req.location?.name || req.location_name || 'Unknown'}</span>
                      </div>
                    </div>

                    {/* Items with quantities */}
                    {req.requisition_items && req.requisition_items.length > 0 && (
                      <div className="border-t pt-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">Chemicals Requested ({req.requisition_items.length} item{req.requisition_items.length !== 1 ? 's' : ''}):</p>
                        <div className="grid gap-2">
                          {req.requisition_items.map((item: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-sm bg-white/50 p-2 rounded border border-red-100">
                              <span className="font-medium">{item.chemical?.name || item.description || 'Unknown Chemical'}</span>
                              <span className="text-xs bg-red-100 text-red-900 px-2 py-0.5 rounded font-semibold">
                                {item.quantity_required || item.quantity_figures} {item.chemical?.measurement_unit || 'units'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Purpose if available */}
                    {req.purpose && (
                      <div className="text-sm border-t pt-3">
                        <span className="text-muted-foreground">Purpose:</span>{' '}
                        <span>{req.purpose}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Requisition Details Dialog - Full Details for Approvers */}
      {selectedRequisition && (
        <Dialog open={!!selectedRequisition} onOpenChange={() => { setSelectedRequisition(null); setLiveSourceStock({}); }}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-primary" />
                <div>
                  <DialogTitle className="text-xl">Requisition Details</DialogTitle>
                  <DialogDescription>
                    Full details of the selected requisition request
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {/* Header with requisition number and status */}
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="text-lg font-bold">{selectedRequisition.requisition_number}</h3>
                <p className="text-muted-foreground">{selectedRequisition.department}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Submitted: {new Date(selectedRequisition.created_at).toLocaleString()}
                </p>
              </div>
              <div>{getStatusBadge(selectedRequisition.status)}</div>
            </div>

            {/* Requester and Location Info */}
            <div className="grid grid-cols-2 gap-6 py-4 border-b">
              <div>
                <Label className="text-xs uppercase text-muted-foreground tracking-wider">Requested By</Label>
                <p className="font-semibold mt-1">{selectedRequisition.requester?.full_name || 'Unknown'}</p>
                <p className="text-sm text-muted-foreground">{selectedRequisition.requester?.user_roles?.name || 'Unknown Role'}</p>
                <p className="text-sm text-muted-foreground">Dept: {selectedRequisition.department}</p>
                {selectedRequisition.requester?.employee_id && (
                  <p className="text-sm text-muted-foreground">ID: {selectedRequisition.requester.employee_id}</p>
                )}
                {selectedRequisition.requester?.phone && (
                  <p className="text-sm text-muted-foreground">Phone: {selectedRequisition.requester.phone}</p>
                )}
              </div>
              <div>
                <Label className="text-xs uppercase text-muted-foreground tracking-wider">Location</Label>
                <p className="font-semibold mt-1">{selectedRequisition.location?.name || 'Unknown'}</p>
                <p className="text-sm text-muted-foreground">{selectedRequisition.location?.qcc_regions?.name || ''} Region</p>
                <p className="text-sm text-muted-foreground">Type: {selectedRequisition.location?.type || 'N/A'}</p>
              </div>
            </div>

            {/* Purpose */}
            <div className="py-3 border-b">
              <Label className="text-xs uppercase text-muted-foreground tracking-wider">Purpose</Label>
              <p className="font-medium mt-1">{selectedRequisition.purpose || 'Not specified'}</p>
            </div>

            {/* Chemical Items Requested - Full Table with Stock Impact Analysis */}
            <div className="py-4 border-b">
              <div className="flex items-center justify-between mb-3">
                <Label className="text-xs uppercase text-muted-foreground tracking-wider">
                  Chemicals Requested ({selectedRequisition.requisition_items?.length || 0} Item{(selectedRequisition.requisition_items?.length || 0) !== 1 ? 's' : ''})
                </Label>
                {(() => {
                  const roleName = user?.user_roles?.name || ''
                  const isIssuerOnly = roleName === 'Regional Store Keeper' || roleName === 'District Store Keeper'
                  const nextApproverForAction = getNextApprover(selectedRequisition)
                  const canApprove = !isIssuerOnly && nextApproverForAction && nextApproverForAction.role === roleName
                  
                  return canApprove ? (
                    <Button
                      size="sm"
                      variant={isEditingItems ? "default" : "outline"}
                      onClick={() => {
                        if (isEditingItems) {
                          // Save edits
                          setEditableItems(new Map())
                        }
                        setIsEditingItems(!isEditingItems)
                      }}
                      className="text-xs"
                    >
                      {isEditingItems ? 'Done Editing' : 'Edit Quantities'}
                    </Button>
                  ) : null
                })()}
              </div>
              
              {selectedRequisition.requisition_items && selectedRequisition.requisition_items.length > 0 ? (
                <div className="mt-3 space-y-3">
                  <Alert className="bg-blue-50 border-blue-200">
                    <AlertCircle className="h-4 w-4 text-blue-600" />
                    <AlertDescription className="text-sm text-blue-900">
                      <strong>Decision Support:</strong> Current stock and projected stock after issuance to help approve/reject based on available quantities
                      {isEditingItems && <> • You can modify quantities and add edit reasons below</>}
                    </AlertDescription>
                  </Alert>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">#</th>
                          <th className="px-3 py-2 text-left font-medium">Chemical</th>
                          <th className="px-3 py-2 text-right font-medium">Qty Requested</th>
                          <th className="px-3 py-2 text-left font-medium">Unit</th>
                          <th className="px-3 py-2 text-right font-medium">Current Stock</th>
                          <th className="px-3 py-2 text-right font-medium">Stock After Issuance</th>
                          <th className="px-3 py-2 text-right font-medium">Amount (GHS)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedRequisition.requisition_items.map((item: any, idx: number) => {
                          const edited = editableItems.get(item.id)
                          const qtyRequested = edited?.quantity_figures ?? (item.quantity_figures || 0)
                          // Prefer live stock from the issuing store; fall back to stored stock_on_hand
                          const currentStock = liveSourceStock[item.chemical_id] ?? item.stock_on_hand ?? 0
                          const stockAfterIssuance = Math.max(0, currentStock - qtyRequested)
                          const isLowStock = stockAfterIssuance < 5
                          const isModified = !!edited
                          
                          return (
                            <tr key={item.id || idx} className={`border-t ${isModified ? 'bg-amber-50' : isLowStock ? 'bg-red-50' : ''}`}>
                              <td className="px-3 py-2">{idx + 1}</td>
                              <td className="px-3 py-2 font-medium">{item.chemical?.name || item.description || 'Unknown'}</td>
                              <td className="px-3 py-2 text-right">
                                {isEditingItems ? (
                                  <Input
                                    type="number"
                                    min="0"
                                    value={qtyRequested}
                                    onChange={(e) => {
                                      const newQty = parseInt(e.target.value, 10) || 0
                                      const updated = new Map(editableItems)
                                      updated.set(item.id, {
                                        ...edited,
                                        quantity_figures: newQty,
                                        amount_ghc: newQty * (item.unit_rate || 0)
                                      })
                                      setEditableItems(updated)
                                    }}
                                    className="w-20 text-right text-xs"
                                  />
                                ) : (
                                  <span className={`font-semibold ${isModified ? 'text-amber-600' : 'text-orange-600'}`}>
                                    {qtyRequested}
                                    {isModified && ' (edited)'}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2">{item.chemical?.measurement_unit || 'Units'}</td>
                              <td className="px-3 py-2 text-right">
                                <span className={`font-semibold px-2 py-1 rounded ${currentStock > 10 ? 'bg-green-100 text-green-900' : 'bg-yellow-100 text-yellow-900'}`}>
                                  {currentStock}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <span className={`font-semibold px-2 py-1 rounded ${isLowStock ? 'bg-red-200 text-red-900' : stockAfterIssuance < 10 ? 'bg-yellow-100 text-yellow-900' : 'bg-green-100 text-green-900'}`}>
                                  {stockAfterIssuance}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                {edited?.amount_ghc.toFixed(2) ?? (item.amount_ghc ? `${item.amount_ghc.toFixed(2)}` : '—')}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {isEditingItems && editableItems.size > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
                      <Label className="text-sm font-semibold text-amber-900">Edit Reasons for Modified Items</Label>
                      {Array.from(editableItems.entries()).map(([itemId, edit]) => {
                        const item = selectedRequisition.requisition_items.find((i: any) => i.id === itemId)
                        return (
                          <div key={itemId} className="space-y-1">
                            <Label className="text-xs text-amber-800">{item?.chemical?.name || 'Item'}</Label>
                            <Input
                              placeholder={`Reason for changing quantity from ${item?.quantity_figures || 0} to ${edit.quantity_figures}`}
                              value={edit.edit_reason}
                              onChange={(e) => {
                                const updated = new Map(editableItems)
                                updated.set(itemId, { ...edit, edit_reason: e.target.value })
                                setEditableItems(updated)
                              }}
                              className="text-sm"
                            />
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">No items listed</p>
              )}
            </div>

            {/* Approval Flow */}
            <div className="py-4 border-b">
              <Label className="text-xs uppercase text-muted-foreground tracking-wider mb-3 block">
                Approval Flow &amp; Status
              </Label>
              <RequestApprovalFlow type="requisition" record={selectedRequisition} />
            </div>

            {/* Approval Remarks + Action Buttons — only for roles that can approve, never for RSK/DSK who only issue */}
            {(() => {
              const roleName = user?.user_roles?.name || ''
              const isIssuerOnly =
                roleName === 'Regional Store Keeper' ||
                roleName === 'District Store Keeper'
              const nextApproverForAction = getNextApprover(selectedRequisition)
              const canApprove = !isIssuerOnly && nextApproverForAction && nextApproverForAction.role === roleName
              if (isIssuerOnly) {
                return (
                  <div className="flex justify-end pt-4 border-t">
                    <Button variant="outline" onClick={() => setSelectedRequisition(null)}>
                      Close
                    </Button>
                  </div>
                )
              }
              return (
                <>
                  {canApprove && (
                    <div className="space-y-3 pt-2 border-t pt-4">
                      {/* Edit Summary */}
                      {editableItems.size > 0 && (
                        <Alert className="bg-amber-50 border-amber-200">
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                          <AlertDescription className="text-sm text-amber-900">
                            <strong>{editableItems.size} item(s) modified:</strong> Quantity adjustments made. Ensure reasons are documented.
                          </AlertDescription>
                        </Alert>
                      )}

                      {/* Main Approval Remarks */}
                      <div>
                        <Label htmlFor="remarks" className="text-sm font-medium mb-2 block">
                          Approval Remarks & Decision Notes
                        </Label>
                        <Textarea
                          id="remarks"
                          placeholder={editableItems.size > 0 ? 
                            "Document your approval decision and any changes made to quantities..." 
                            : "Add any comments for this approval decision..."
                          }
                          value={approvalRemarks}
                          onChange={(e) => setApprovalRemarks(e.target.value)}
                          rows={3}
                          className="text-sm"
                        />
                      </div>

                      {/* Edit Summary Details */}
                      {editableItems.size > 0 && (
                        <Alert className="bg-blue-50 border-blue-200">
                          <AlertCircle className="h-4 w-4 text-blue-600" />
                          <AlertDescription className="text-xs text-blue-900">
                            <strong>Changes Summary:</strong><br/>
                            {Array.from(editableItems.entries()).map(([itemId, edit]) => {
                              const item = selectedRequisition.requisition_items.find((i: any) => i.id === itemId)
                              return (
                                <div key={itemId} className="mt-1">
                                  • {item?.chemical?.name}: {item?.quantity_figures || 0} → {edit.quantity_figures} {edit.edit_reason && `(${edit.edit_reason})`}
                                </div>
                              )
                            })}
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-4 border-t">
                    {canApprove && (
                      <>
                        <Button
                          onClick={() => {
                            handleApproveRequisition(selectedRequisition.id, true)
                            setSelectedRequisition(null)
                            setEditableItems(new Map())
                            setIsEditingItems(false)
                          }}
                          disabled={isSubmitting}
                          className="bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Approve
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => {
                            handleApproveRequisition(selectedRequisition.id, false)
                            setSelectedRequisition(null)
                            setEditableItems(new Map())
                            setIsEditingItems(false)
                          }}
                          disabled={isSubmitting}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        setSelectedRequisition(null)
                        setEditableItems(new Map())
                        setIsEditingItems(false)
                      }}
                    >
                      Close
                    </Button>
                  </div>
                </>
              )
            })()}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
