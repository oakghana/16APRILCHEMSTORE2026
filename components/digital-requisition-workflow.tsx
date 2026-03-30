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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CheckCircle2, AlertTriangle, Loader2, Plus, FileText, ArrowRight, Clock, User } from 'lucide-react'
import { toast } from 'sonner'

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

  useEffect(() => {
    // fetch user first, then requisitions (fetchRequisitions reads from localStorage directly so order is fine)
    fetchUser()
    fetchRequisitions()
    fetchChemicals()
  }, [])

  // Re-fetch requisitions when user state updates (handles async user resolution)
  useEffect(() => {
    if (user) {
      fetchRequisitions()
    }
  }, [user?.id])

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

      // Determine the current user from localStorage so we can filter correctly
      let currentUser: any = null
      try {
        const stored = localStorage.getItem('qcc_user')
        if (stored) currentUser = JSON.parse(stored)
      } catch {}

      const roleName = currentUser?.user_roles?.name || ''
      const locationId = currentUser?.location_id
      const dept = (currentUser?.department || '').toLowerCase()

      let query = supabase
        .from('chemical_requisitions')
        .select(`
          *,
          requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, user_roles(name), department),
          location:qcc_locations!chemical_requisitions_location_id_fkey(name, type)
        `)
        .order('created_at', { ascending: false })

      // Role-based scoping
      if (roleName === 'Regional Manager') {
        // RM sees requisitions from their location, not yet RM-approved
        query = query.eq('location_id', locationId).is('regional_manager_id', null)
      } else if (roleName === 'Regional Store Keeper') {
        // RSK sees RM-approved items from their location
        query = query.eq('location_id', locationId).not('regional_manager_id', 'is', null)
      } else if (roleName === 'District Officer') {
        query = query.eq('location_id', locationId).is('district_officer_id', null)
      } else if (roleName === 'District Store Keeper') {
        query = query.eq('location_id', locationId).not('district_officer_id', 'is', null)
      } else if (roleName === 'Head Office Head of Department') {
        // HOD sees HO requisitions not yet HOD-approved
        query = query.is('hod_id', null)
      } else if (roleName === 'Head Office Executive') {
        // HO Executive sees HO requisitions where executive hasn't acted yet
        query = query.is('executive_id', null)
      } else if (roleName === 'Head Office Account Head') {
        // Account Head sees exec-approved requisitions awaiting account head sign-off
        query = query.not('executive_id', 'is', null).is('account_head_id', null)
      } else if (roleName === 'Head Office Central Stores Keeper') {
        // HO CSK sees fully approved requisitions ready for issuance
        query = query.not('account_head_id', 'is', null)
      } else {
        // Any other staff — see only their own submitted requisitions
        if (currentUser?.id) {
          query = query.eq('requested_by', currentUser.id)
        }
      }

      const { data, error } = await query
      if (error) throw error
      setRequisitions(data || [])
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
          head_office_executive_approval: approve ? 'approved' : 'rejected',
          head_office_executive_notes: approvalRemarks,
          head_office_executive_approved_at: now,
          head_office_executive_id: user?.id,
        }
      } else if (roleName === 'Head Office Account Head') {
        updateData = {
          head_office_account_head_approval: approve ? 'approved' : 'rejected',
          head_office_account_head_notes: approvalRemarks,
          head_office_account_head_approved_at: now,
          head_office_account_head_id: user?.id,
        }
      } else {
        // Regional Manager or fallback — use legacy status field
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
    const statusConfig: Record<string, string> = {
      'Draft': 'bg-gray-100 text-gray-800',
      'Submitted': 'bg-blue-100 text-blue-800',
      'Approved': 'bg-green-100 text-green-800',
      'Rejected': 'bg-red-100 text-red-800',
      'Issued': 'bg-purple-100 text-purple-800',
    }
    return <Badge className={statusConfig[status] || 'bg-gray-100'}>{status}</Badge>
  }

  const getApprovalFlow = () => {
    const locType = (user as any)?.qcc_locations?.type || (user as any)?.location_type || ''
    const dept = ((user as any)?.department || '').toLowerCase()
    const isAccountsDept = dept === 'accounts' || dept === 'finance' || dept === 'accounts department'
    const isHOCSK = user?.user_roles?.name === 'Head Office Central Stores Keeper'

    if (locType === 'region') {
      return [
        { step: 1, role: 'You submit', icon: '📋' },
        { step: 2, role: 'Regional Manager', icon: '✔' },
        { step: 3, role: 'Regional Store Keeper', icon: '🏬' },
      ]
    } else if (locType === 'district') {
      return [
        { step: 1, role: 'You submit', icon: '📋' },
        { step: 2, role: 'District Officer', icon: '✔' },
        { step: 3, role: 'District Store Keeper', icon: '🏬' },
      ]
    } else if (isAccountsDept || isHOCSK) {
      return [
        { step: 1, role: 'You submit', icon: '📋' },
        { step: 2, role: 'HO Executive', icon: '✔' },
        { step: 3, role: 'HO Account Head', icon: '✔' },
        { step: 4, role: 'HO Central SK', icon: '🏬' },
      ]
    } else {
      return [
        { step: 1, role: 'You submit', icon: '📋' },
        { step: 2, role: 'HO Head of Dept', icon: '✔' },
        { step: 3, role: 'HO Executive', icon: '✔' },
        { step: 4, role: 'HO Account Head', icon: '✔' },
        { step: 5, role: 'HO Central SK', icon: '🏬' },
      ]
    }
  }

  const getApprovalSubtitle = () => {
    const locType = (user as any)?.qcc_locations?.type || (user as any)?.location_type || ''
    const dept = ((user as any)?.department || '').toLowerCase()
    const isAccountsDept = dept === 'accounts' || dept === 'finance' || dept === 'accounts department'
    const isHOCSK = user?.user_roles?.name === 'Head Office Central Stores Keeper'

    if (locType === 'region') return 'RM → Regional Store Keeper approval chain'
    if (locType === 'district') return 'District Officer → District Store Keeper approval chain'
    if (isAccountsDept || isHOCSK) return 'HO Executive → Account Head → HO Central SK'
    return 'HOD → HO Executive → Account Head → HO Central SK'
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
                          <div className="text-2xl mb-1">{step.icon}</div>
                          <span className="text-xs font-medium">{step.role}</span>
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
            Pending ({requisitions.filter(r => r.status === 'Submitted').length})
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved ({requisitions.filter(r => r.status === 'Approved').length})
          </TabsTrigger>
          <TabsTrigger value="issued">
            Issued ({requisitions.filter(r => r.status === 'Issued').length})
          </TabsTrigger>
          <TabsTrigger value="rejected">
            Rejected ({requisitions.filter(r => r.status === 'Rejected').length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {requisitions.filter(r => r.status === 'Submitted').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No pending requisitions</AlertDescription>
            </Alert>
          ) : (
            requisitions.filter(r => r.status === 'Submitted').map((req) => (
              <Card key={req.id} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-lg">{req.requisition_number}</h3>
                      <p className="text-sm text-muted-foreground">{req.department}</p>
                      <p className="text-sm mt-2 line-clamp-2">{req.purpose}</p>
                    </div>
                    {getStatusBadge(req.status)}
                  </div>

                  {[
                    'Regional Manager',
                    'Regional Store Keeper',
                    'District Officer',
                    'District Store Keeper',
                    'Head Office Head of Department',
                    'Head Office Executive',
                    'Head Office Account Head',
                  ].includes(user?.user_roles?.name) ? (
                    <div className="space-y-3">
                      <div className="text-xs text-muted-foreground font-medium">
                        Approving as: <span className="text-foreground">{user?.user_roles?.name}</span>
                      </div>
                      <Textarea
                        placeholder="Add remarks or comments..."
                        value={approvalRemarks}
                        onChange={(e) => setApprovalRemarks(e.target.value)}
                        className="min-h-16"
                      />
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => handleApproveRequisition(req.id, false)}
                          disabled={isSubmitting}
                          className="flex-1"
                        >
                          Reject
                        </Button>
                        <Button
                          onClick={() => handleApproveRequisition(req.id, true)}
                          disabled={isSubmitting}
                          className="flex-1"
                        >
                          Approve
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 p-3 bg-blue-50 rounded">
                      <Clock className="h-4 w-4 text-blue-600" />
                      <span className="text-sm text-blue-700">Awaiting approval from designated approver</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4">
          {requisitions.filter(r => r.status === 'Approved').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No approved requisitions</AlertDescription>
            </Alert>
          ) : (
            requisitions.filter(r => r.status === 'Approved').map((req) => (
              <Card key={req.id} className="border-green-200 bg-green-50">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{req.requisition_number}</h3>
                      <p className="text-sm text-muted-foreground">{req.department}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                      {getStatusBadge(req.status)}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="issued" className="space-y-4">
          {requisitions.filter(r => r.status === 'Issued').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No issued requisitions</AlertDescription>
            </Alert>
          ) : (
            requisitions.filter(r => r.status === 'Issued').map((req) => (
              <Card key={req.id} className="border-purple-200 bg-purple-50">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{req.requisition_number}</h3>
                      <p className="text-sm text-muted-foreground">Issued: {new Date(req.updated_at).toLocaleDateString()}</p>
                    </div>
                    {getStatusBadge(req.status)}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="space-y-4">
          {requisitions.filter(r => r.status === 'Rejected').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No rejected requisitions</AlertDescription>
            </Alert>
          ) : (
            requisitions.filter(r => r.status === 'Rejected').map((req) => (
              <Card key={req.id} className="border-red-200 bg-red-50">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{req.requisition_number}</h3>
                      <p className="text-sm text-muted-foreground">{req.department}</p>
                    </div>
                    {getStatusBadge(req.status)}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
