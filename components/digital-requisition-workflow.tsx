'use client'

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
import { toast } from 'sonner'
import { detectApprovalBottleneck, formatBottleneckMessage, getPendingApprovers } from '@/utils/approval-bottleneck'
import { PaginationControls } from '@/components/pagination-controls'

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

      // Use server-side API route (service role) to bypass RLS
      const res = await fetch('/api/requisitions/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleName: currentUser?.user_roles?.name || '',
          userId: currentUser.id,
          locationId: currentUser.location_id,
          department: currentUser.department || '',
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to fetch requisitions')
      setRequisitions(json.requisitions || [])
    } catch (error) {
      console.error('Error fetching requisitions:', error)
      toast.error('Failed to load requisitions')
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
      toast.error('Please add at least one item')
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

      toast.success(`Requisition ${requisitionNumber} created successfully`)
      setNewRequisition({ department: '', purpose: '', items: [] })
      setIsDialogOpen(false)
      fetchRequisitions()
    } catch (error) {
      console.error('Error creating requisition:', error)
      toast.error('Failed to create requisition')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleApproveRequisition = async (requisitionId: number, approve: boolean) => {
    try {
      setIsSubmitting(true)

      const now = new Date().toISOString()
      const roleName = user?.user_roles?.name

      // Role-specific columns on chemical_requisitions
      let updateData: Record<string, any> = {}
      if (roleName === 'Regional Manager') {
        updateData = {
          regional_manager_id: user?.id,
          regional_manager_approval: approve ? 'approved' : 'rejected',
          regional_manager_approved_at: now,
          regional_manager_remarks: approvalRemarks,
        }
        if (!approve) updateData.status = 'Rejected'
      } else if (roleName === 'Regional Store Keeper') {
        updateData = {
          regional_store_keeper_id: user?.id,
          regional_store_keeper_approval: approve ? 'approved' : 'rejected',
          regional_store_keeper_approved_at: now,
          regional_store_keeper_remarks: approvalRemarks,
          status: approve ? 'Approved' : 'Rejected',
        }
      } else if (roleName === 'District Officer') {
        updateData = {
          district_officer_id: user?.id,
          district_officer_approval: approve ? 'approved' : 'rejected',
          district_officer_approved_at: now,
          district_officer_remarks: approvalRemarks,
        }
        if (!approve) updateData.status = 'Rejected'
      } else if (roleName === 'District Store Keeper') {
        updateData = {
          district_store_keeper_id: user?.id,
          district_store_keeper_approval: approve ? 'approved' : 'rejected',
          district_store_keeper_approved_at: now,
          district_store_keeper_remarks: approvalRemarks,
          status: approve ? 'Approved' : 'Rejected',
        }
      } else if (roleName === 'Head Office Head of Department') {
        updateData = {
          hod_id: user?.id,
          hod_approval: approve ? 'approved' : 'rejected',
          hod_approved_at: now,
          hod_remarks: approvalRemarks,
        }
      } else if (roleName === 'Head Office Executive') {
        updateData = {
          executive_id: user?.id,
          executive_approval: approve ? 'approved' : 'rejected',
          executive_approved_at: now,
          executive_remarks: approvalRemarks,
        }
        if (!approve) updateData.status = 'Rejected'
      } else if (roleName === 'Head Office Account Head') {
        updateData = {
          account_head_id: user?.id,
          account_head_approval: approve ? 'approved' : 'rejected',
          account_head_approved_at: now,
          account_head_remarks: approvalRemarks,
        }
        if (!approve) updateData.status = 'Rejected'
      } else if (roleName === 'Head Office Central Stores Keeper') {
        updateData = {
          central_store_keeper_id: user?.id,
          central_store_keeper_processed_at: now,
          central_store_keeper_remarks: approvalRemarks,
          status: approve ? 'Approved' : 'Rejected',
        }
      } else {
        // Fallback — use legacy status field
        updateData = { status: approve ? 'Approved' : 'Rejected' }
      }

      // Update chemical_requisitions with role-specific columns
      const { error: updateError } = await supabase
        .from('chemical_requisitions')
        .update(updateData)
        .eq('id', requisitionId)

      if (updateError) throw updateError

      toast.success(`Requisition ${approve ? 'approved' : 'rejected'} successfully`)
      setApprovalRemarks('')
      setSelectedRequisition(null)
      fetchRequisitions()
    } catch (error) {
      console.error('Error processing approval:', error)
      toast.error('Failed to process approval')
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

  const getApprovalFlow = () => {
    const locType = (user as any)?.qcc_locations?.type || (user as any)?.location_type || ''
    const dept = ((user as any)?.department || '').toLowerCase()
    const isAccountsDept = dept === 'accounts' || dept === 'finance' || dept === 'accounts department'
    const isHOCSK = user?.user_roles?.name === 'Head Office Central Stores Keeper'

    if (locType === 'region') {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'Regional Manager', icon: '2' },
        { step: 3, role: 'Regional Store Keeper', icon: '3' },
      ]
    } else if (locType === 'district') {
      return [
        { step: 1, role: 'You submit', icon: '1' },
        { step: 2, role: 'District Officer', icon: '2' },
        { step: 3, role: 'District Store Keeper', icon: '3' },
      ]
    } else if (isAccountsDept || isHOCSK) {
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
    const locType = (user as any)?.qcc_locations?.type || (user as any)?.location_type || ''
    const dept = ((user as any)?.department || '').toLowerCase()
    const isAccountsDept = dept === 'accounts' || dept === 'finance' || dept === 'accounts department'
    const isHOCSK = user?.user_roles?.name === 'Head Office Central Stores Keeper'

    if (locType === 'region') return 'RM -> Regional Store Keeper approval chain'
    if (locType === 'district') return 'District Officer -> District Store Keeper approval chain'
    if (isAccountsDept || isHOCSK) return 'HO Executive -> Account Head -> HO Central SK'
    return 'HOD -> HO Executive -> Account Head -> HO Central SK'
  }

  // Determine next approver for a requisition
  const getNextApprover = (req: any) => {
    if (!req.hod_id && !req.executive_id) {
      // If from Accounts dept or Store Keeper, skip HOD
      const reqDept = (req.department || '').toLowerCase()
      const reqRole = req.requester?.user_roles?.name || ''
      const isAccountsOrSK = reqDept === 'accounts' || reqRole === 'Head Office Central Stores Keeper'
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
    if (req.account_head_id && !req.central_store_keeper_id) {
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
  const approvedReqs = requisitions.filter(r => (r.status || '').toLowerCase() === 'approved')
  const issuedReqs = requisitions.filter(r => (r.status || '').toLowerCase() === 'issued')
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
                            onClick={() => setSelectedRequisition(req)}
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
              <AlertDescription>No approved requisitions</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {approvedReqs.map((req: any) => (
                <Card key={req.id} className="border">
                  <CardContent className="pt-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{req.requisition_number}</h3>
                          {getStatusBadge(req.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(req.created_at).toLocaleDateString()}
                      </p>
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
                  <CardContent className="pt-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{req.requisition_number}</h3>
                          {getStatusBadge(req.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(req.created_at).toLocaleDateString()}
                      </p>
                    </div>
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
                <Card key={req.id} className="border border-red-200">
                  <CardContent className="pt-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{req.requisition_number}</h3>
                          {getStatusBadge(req.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">{req.department}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(req.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Requisition Details Dialog - Full Details for Approvers */}
      {selectedRequisition && (
        <Dialog open={!!selectedRequisition} onOpenChange={() => setSelectedRequisition(null)}>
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

            {/* Chemical Items Requested - Full Table */}
            <div className="py-4 border-b">
              <Label className="text-xs uppercase text-muted-foreground tracking-wider">
                Chemicals Requested ({selectedRequisition.requisition_items?.length || 0} Item{(selectedRequisition.requisition_items?.length || 0) !== 1 ? 's' : ''})
              </Label>
              {selectedRequisition.requisition_items && selectedRequisition.requisition_items.length > 0 ? (
                <div className="mt-3 border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">#</th>
                        <th className="px-3 py-2 text-left font-medium">Chemical</th>
                        <th className="px-3 py-2 text-right font-medium">Qty</th>
                        <th className="px-3 py-2 text-left font-medium">Unit</th>
                        <th className="px-3 py-2 text-right font-medium">Stock on Hand</th>
                        <th className="px-3 py-2 text-right font-medium">Amount (GHS)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRequisition.requisition_items.map((item: any, idx: number) => (
                        <tr key={item.id || idx} className="border-t">
                          <td className="px-3 py-2">{idx + 1}</td>
                          <td className="px-3 py-2 font-medium">{item.chemical?.name || item.description || 'Unknown'}</td>
                          <td className="px-3 py-2 text-right">{item.quantity_figures || 0}</td>
                          <td className="px-3 py-2">{item.chemical?.measurement_unit || 'Units'}</td>
                          <td className="px-3 py-2 text-right">{item.stock_on_hand ?? '—'}</td>
                          <td className="px-3 py-2 text-right">{item.amount_ghc ? `${item.amount_ghc.toFixed(2)}` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">No items listed</p>
              )}
            </div>

            {/* Approval Trail */}
            <div className="py-4 border-b">
              <Label className="text-xs uppercase text-muted-foreground tracking-wider">Approval Trail</Label>
              <div className="mt-3 space-y-2">
                {selectedRequisition.hod_id && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>HOD Approved</span>
                    {selectedRequisition.hod_approved_at && (
                      <span className="text-muted-foreground">
                        — {new Date(selectedRequisition.hod_approved_at).toLocaleString()}
                      </span>
                    )}
                  </div>
                )}
                {selectedRequisition.executive_id && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>HO Executive Approved</span>
                    {selectedRequisition.executive_approved_at && (
                      <span className="text-muted-foreground">
                        — {new Date(selectedRequisition.executive_approved_at).toLocaleString()}
                      </span>
                    )}
                  </div>
                )}
                {selectedRequisition.account_head_id && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Account Head Approved</span>
                    {selectedRequisition.account_head_approved_at && (
                      <span className="text-muted-foreground">
                        — {new Date(selectedRequisition.account_head_approved_at).toLocaleString()}
                      </span>
                    )}
                  </div>
                )}
                {selectedRequisition.regional_manager_id && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-600" />
                    <span>Regional Manager Approved</span>
                  </div>
                )}
                {!selectedRequisition.hod_id && !selectedRequisition.executive_id && !selectedRequisition.account_head_id && !selectedRequisition.regional_manager_id && (
                  <p className="text-sm text-muted-foreground">No approvals yet — awaiting first approval</p>
                )}
              </div>
            </div>

            {/* Next Approver Alert */}
            {(() => {
              const nextApproverForDialog = getNextApprover(selectedRequisition)
              return nextApproverForDialog ? (
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                    <span className="text-sm font-medium text-amber-800">
                      Awaiting approval from: {nextApproverForDialog.role}
                    </span>
                  </div>
                </div>
              ) : null
            })()}

            {/* Approval Remarks Input */}
            <div className="space-y-2 pt-2">
              <Label htmlFor="remarks">Approval Remarks (optional)</Label>
              <Textarea
                id="remarks"
                placeholder="Add any comments for this approval decision..."
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                rows={3}
              />
            </div>

            {/* Action Buttons */}
            {user?.user_roles?.name && (() => {
              const nextApproverForAction = getNextApprover(selectedRequisition)
              const canApprove = nextApproverForAction && nextApproverForAction.role === user.user_roles.name
              return (
                <div className="flex justify-end gap-2 pt-4 border-t">
                  {canApprove && (
                    <>
                      <Button
                        onClick={() => {
                          handleApproveRequisition(selectedRequisition.id, true)
                          setSelectedRequisition(null)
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
                        }}
                        disabled={isSubmitting}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  <Button variant="outline" onClick={() => setSelectedRequisition(null)}>
                    Close
                  </Button>
                </div>
              )
            })()}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
