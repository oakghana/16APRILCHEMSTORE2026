'use client'

// Build cache buster: pragmatic-plan-complete-20260331-v9
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getApprovalWorkflow, getWorkflowSummary } from '@/utils/location-approval-workflow'
import { generateRequisitionPDF, downloadPDF } from '@/lib/pdf-generator'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Trash2, Plus, Loader2, Package, ClipboardList, Download } from 'lucide-react'
import { toast } from 'sonner'

interface StockEntry {
  chemical_id: number
  current_stock: number
  minimum_stock: number
  unit_price: number
}

interface ChemicalWithStock {
  id: number
  name: string
  measurement_unit: string
  stock: number // stock at user's location
}

interface ChemicalRequisitionFormProps {
  onStartIssuance?: (requisitionId?: number) => void
  isHOD?: boolean
}

export function ChemicalRequisitionForm({ onStartIssuance, isHOD = false }: ChemicalRequisitionFormProps = {}) {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [chemicals, setChemicals] = useState<ChemicalWithStock[]>([])
  const [locations, setLocations] = useState<any[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [requisitions, setRequisitions] = useState<any[]>([])

  const [formData, setFormData] = useState({
    department: '',
    purpose: 'immediate_use',
    target_store_id: '',
    officer_name: '',
    officer_rank: '',
    notes: '',
  })

  const [items, setItems] = useState<any[]>([
    { chemical_id: '', quantity: '', works_order_no: '' },
  ])

  // ── Load user from localStorage (custom auth) ──────────────────────────
  const loadUser = useCallback(async () => {
    const stored = localStorage.getItem('qcc_user')
    if (!stored) return
    const parsed = JSON.parse(stored)
    // Fetch full profile with role join
    const { data: full } = await supabase
      .from('qcc_users')
      .select('*, user_roles(name), qcc_locations(name, type)')
      .eq('id', parsed.id)
      .single()
    const userData = full || parsed
    setUser(userData)
    // Auto-fill form fields from user profile
    setFormData(prev => ({
      ...prev,
      officer_name: userData.full_name || prev.officer_name,
      officer_rank: userData.user_roles?.name || userData.department || prev.officer_rank,
      department: userData.department || prev.department,
    }))
  }, [])

  // ── Fetch chemicals with stock at user's location ──────────────────────
  const fetchChemicalsWithStock = useCallback(async (locationId: number | null) => {
    const { data: chems, error } = await supabase
      .from('chemicals')
      .select('id, name, measurement_unit')
      .eq('active', true)
      .order('name')

    if (error || !chems) return

    if (locationId) {
      const { data: stock } = await supabase
        .from('chemical_stock')
        .select('chemical_id, current_stock')
        .eq('location_id', locationId)

      const stockMap: Record<number, number> = {}
      ;(stock || []).forEach((s: StockEntry) => {
        stockMap[s.chemical_id] = s.current_stock
      })

      setChemicals(
        chems.map((c: any) => ({
          id: c.id,
          name: c.name,
          measurement_unit: c.measurement_unit || '',
          stock: stockMap[c.id] ?? 0,
        }))
      )
    } else {
      setChemicals(
        chems.map((c: any) => ({
          id: c.id,
          name: c.name,
          measurement_unit: c.measurement_unit || '',
          stock: 0,
        }))
      )
    }
  }, [])

  const fetchLocations = useCallback(async () => {
    const { data } = await supabase
      .from('qcc_locations')
      .select('*')
      .eq('active', true)
      .order('name')
    setLocations(data || [])
  }, [])

  const fetchRequisitions = useCallback(async (userId: number, roleName?: string) => {
    // HO Central SK, HO Executive, HO Accounts Head, and Admin see ALL requisitions for tracking
    const isHOTracker = roleName && [
      'Head Office Central Stores Keeper',
      'Head Office Executive',
      'Head Office Authority',
      'Head Office Account Head',
      'Admin',
    ].includes(roleName)

    try {
      const params = new URLSearchParams({
        userId: String(userId),
        hoTracker: isHOTracker ? 'true' : 'false',
      })
      const res = await fetch(`/api/requisitions/list?${params}`)
      if (!res.ok) throw new Error('Failed to fetch requisitions')
      const data = await res.json()
      setRequisitions(data || [])
    } catch (err) {
      console.error('[v0] fetchRequisitions error:', err)
    }
  }, [])

  useEffect(() => {
    loadUser()
    fetchLocations()
  }, [])

  useEffect(() => {
    if (user) {
      fetchChemicalsWithStock(user.location_id || null)
      fetchRequisitions(user.id, user.user_roles?.name)
    }
  }, [user])

  const handleAddItem = () => {
    setItems([...items, { chemical_id: '', quantity: '', works_order_no: '' }])
  }

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const handleItemChange = (index: number, field: string, value: any) => {
    const updated = [...items]
    updated[index][field] = value
    setItems(updated)
  }

  // ── Approval workflow routing ─────────────────────────────────────────
  // Agreed approval chains:
  //   REGION:   RM (Regional Manager) → Regional Store Keeper
  //   DISTRICT: District Officer → District Store Keeper
  //   HO (non-Accounts staff):  HOD → HO Executive → HO Account Head → HO CSK issues
  //   HO (Accounts/CSK staff):  HO Executive → HO Account Head → HO CSK issues (skip HOD)
  const routeApprovals = async (requisitionId: number, locationId: number) => {
    try {
      const { data: locData } = await supabase
        .from('qcc_locations')
        .select('type')
        .eq('id', locationId)
        .maybeSingle()

      const locType = locData?.type || ''

      if (locType === 'region') {
        // ── REGIONAL FLOW: RM first → Regional Store Keeper second ──────────
        // Create workflow entry
        await supabase.from('request_and_approval_workflow').insert({
          request_type: 'regional_requisition',
          requester_id: user?.id,
          requester_role: user?.user_roles?.name || '',
          requester_location_id: locationId,
          location_type: 'region',
          request_details: { requisition_id: requisitionId },
          status: 'pending',
        })

        // Step 1 — Regional Manager (same region)
        const { data: rmRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'Regional Manager').maybeSingle()
        if (rmRole) {
          const { data: rmUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', rmRole.id)
            .eq('location_id', locationId)
            .maybeSingle()
          if (rmUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: rmUser.id,
              approval_type: 'regional_manager',
              status: 'pending',
            })
          }
        }

        // Step 2 — Regional Store Keeper (same location, waits for RM)
        const { data: rskRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'Regional Store Keeper').maybeSingle()
        if (rskRole) {
          const { data: rskUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', rskRole.id)
            .eq('location_id', locationId)
            .maybeSingle()
          if (rskUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: rskUser.id,
              approval_type: 'regional_storekeeper',
              status: 'waiting', // waits for RM to approve first
            })
          }
        }

      } else if (locType === 'district') {
        // ── DISTRICT FLOW: District Officer first → District Store Keeper second
        await supabase.from('request_and_approval_workflow').insert({
          request_type: 'district_requisition',
          requester_id: user?.id,
          requester_role: user?.user_roles?.name || '',
          requester_location_id: locationId,
          location_type: 'district',
          request_details: { requisition_id: requisitionId },
          status: 'pending',
        })

        // Step 1 — District Officer (same location)
        const { data: doRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'District Officer').maybeSingle()
        if (doRole) {
          const { data: doUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', doRole.id)
            .eq('location_id', locationId)
            .maybeSingle()
          if (doUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: doUser.id,
              approval_type: 'district_officer',
              status: 'pending',
            })
          }
        }

        // Step 2 — District Store Keeper (same location, waits for District Officer)
        const { data: dskRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'District Store Keeper').maybeSingle()
        if (dskRole) {
          const { data: dskUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', dskRole.id)
            .eq('location_id', locationId)
            .maybeSingle()
          if (dskUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: dskUser.id,
              approval_type: 'district_storekeeper',
              status: 'waiting', // waits for District Officer to approve first
            })
          }
        }

      } else {
        // ── Head Office path ────────────────────────────────────────────────
        // Rules:
        //   - HO Central Store Keeper submitting → HO Executive → Account Head (no HOD step)
        //   - HO Accounts-dept staff → HO Executive → Account Head (skip HOD)
        //   - All other HO staff → HOD → HO Executive → Account Head
        const requesterRole = user?.user_roles?.name || ''
        const requesterDept = (user?.department || '').toLowerCase()
        const isHOCentralStoreKeeper = requesterRole === 'Head Office Central Stores Keeper'
        const isAccountsDept = requesterDept === 'accounts' || requesterDept === 'finance' || requesterDept === 'accounts department'
        const needsHOD = !isHOCentralStoreKeeper && !isAccountsDept

        // Create the workflow entry — request_type reflects the routing
        await supabase.from('request_and_approval_workflow').insert({
          request_type: 'ho_staff_requisition',
          requester_id: user?.id,
          requester_role: requesterRole,
          requester_location_id: locationId,
          request_details: { requisition_id: requisitionId, needs_hod: needsHOD },
          status: 'pending',
        })

        if (needsHOD) {
          // Step 1: HO Head of Department
          const { data: hodRole } = await supabase
            .from('user_roles').select('id')
            .eq('name', 'Head Office Head of Department').maybeSingle()
          if (hodRole) {
            const { data: hodUser } = await supabase
              .from('qcc_users').select('id')
              .eq('role_id', hodRole.id).maybeSingle()
            if (hodUser) {
              await supabase.from('approval_queue').insert({
                requisition_id: requisitionId,
                approver_id: hodUser.id,
                approval_type: 'hod',
                status: 'pending',
              })
            }
          }
        }

        // Step 2: HO Executive (pending if HOD needed, else pending immediately)
        const { data: hoExRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'Head Office Executive').maybeSingle()
        if (hoExRole) {
          const { data: hoExUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', hoExRole.id).maybeSingle()
          if (hoExUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: hoExUser.id,
              approval_type: 'executive',
              // If no HOD step, HO Executive is first approver (pending); else waits for HOD
              status: needsHOD ? 'waiting' : 'pending',
            })
          }
        }

        // Step 3: HO Account Head — always last for HO path
        const { data: ahRole } = await supabase
          .from('user_roles').select('id')
          .eq('name', 'Head Office Account Head').maybeSingle()
        if (ahRole) {
          const { data: ahUser } = await supabase
            .from('qcc_users').select('id')
            .eq('role_id', ahRole.id).maybeSingle()
          if (ahUser) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: ahUser.id,
              approval_type: 'account_head',
              status: 'waiting', // always waits for upstream approvals
            })
          }
        }
      }
    } catch (err) {
      console.error('Approval routing error (non-critical):', err)
    }
  }

  const handleSubmitRequisition = async () => {
    if (!formData.officer_name.trim()) {
      toast.error('Officer name is required')
      return
    }
    if (!formData.department.trim()) {
      toast.error('Department is required')
      return
    }
    const activeItems = items.filter(i => i.chemical_id && Number(i.quantity) > 0)
    if (activeItems.length === 0) {
      toast.error('Add at least one chemical item with a quantity')
      return
    }
    if (!user) {
      toast.error('User not authenticated. Please refresh and try again.')
      return
    }

    setIsSubmitting(true)

    try {
      const locationId = user.location_id || 1

      // Call the server-side API route which uses the service role key to bypass RLS
      const response = await fetch('/api/requisitions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          header: {
            location_id: locationId,
            department: formData.department,
            purpose: formData.purpose,
            target_store_id: formData.purpose === 'another_store' ? Number(formData.target_store_id) || null : null,
            officer_name: formData.officer_name,
            officer_rank: formData.officer_rank,
            notes: formData.notes,
          },
          items: activeItems.map(item => ({
            chemical_id: parseInt(item.chemical_id),
            quantity: parseFloat(item.quantity),
            works_order_no: item.works_order_no || null,
            stock_on_hand: chemicals.find(c => c.id === parseInt(item.chemical_id))?.stock ?? 0,
          })),
        }),
      })

      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to submit requisition')

      toast.success(`Requisition ${result.requisition_number} submitted for approval!`)

      // Clear form and refresh requisitions list so it appears immediately in sidebar
      setFormData(prev => ({
        ...prev,
        purpose: 'immediate_use',
        target_store_id: '',
        notes: '',
      }))
      setItems([{ chemical_id: '', quantity: '', works_order_no: '' }])
      
      // Refetch requisitions to update the "Your Requisitions" list
      if (user?.id) {
        fetchRequisitions(user.id)
      }
      
      // Show brief success toast (not a full-screen overlay)
      setTimeout(() => {
        toast.success(`Tracking #${result.requisition_number} in "Your Requisitions" panel`)
      }, 500)
    } catch (err: any) {
      toast.error('Failed to submit requisition: ' + (err?.message || 'Unknown error'))
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const statusVariant = (status: string) => {
    switch (status) {
      case 'pending': return 'secondary'
      case 'approved': return 'default'
      case 'rejected': return 'destructive'
      case 'issued': return 'outline'
      default: return 'secondary'
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Chemical Requisition Form</h2>
        <p className="text-sm text-muted-foreground">
          Request chemicals from inventory — Stores Form No. 36
          {user?.qcc_locations?.name && (
            <span className="ml-2 font-medium text-foreground">· {user.qcc_locations.name}</span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Officer Information</CardTitle>
              <CardDescription>Auto-filled from your profile — edit if needed</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="officer_name">Officer Name *</Label>
                  <Input
                    id="officer_name"
                    value={formData.officer_name}
                    onChange={e => setFormData({ ...formData, officer_name: e.target.value })}
                    placeholder="Your full name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="officer_rank">Officer Rank / Title *</Label>
                  <Input
                    id="officer_rank"
                    value={formData.officer_rank}
                    onChange={e => setFormData({ ...formData, officer_rank: e.target.value })}
                    placeholder="Your rank or job title"
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="department">Department *</Label>
                <Input
                  id="department"
                  value={formData.department}
                  onChange={e => setFormData({ ...formData, department: e.target.value })}
                  placeholder="Department name"
                  className="mt-1"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Purpose</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={formData.purpose} onValueChange={v => setFormData({ ...formData, purpose: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="immediate_use">For immediate use</SelectItem>
                  <SelectItem value="another_store">Transfer to another store</SelectItem>
                </SelectContent>
              </Select>

              {formData.purpose === 'another_store' && (
                <Select
                  value={formData.target_store_id}
                  onValueChange={v => setFormData({ ...formData, target_store_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select target store..." />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map(loc => (
                      <SelectItem key={loc.id} value={loc.id.toString()}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Chemical Items *</CardTitle>
                  <CardDescription className="mt-0.5">
                    Stock shown is current stock at <strong>{user?.qcc_locations?.name || 'your location'}</strong>
                  </CardDescription>
                </div>
                <Button onClick={handleAddItem} size="sm" variant="outline" className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {items.map((item, index) => {
                const selectedChem = chemicals.find(c => c.id === parseInt(item.chemical_id))
                return (
                  <div key={index} className="p-4 border rounded-lg space-y-3 bg-muted/30">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">Item {index + 1}</span>
                      {items.length > 1 && (
                        <Button
                          onClick={() => handleRemoveItem(index)}
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>

                    <Select
                      value={item.chemical_id}
                      onValueChange={v => handleItemChange(index, 'chemical_id', v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select chemical..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {chemicals.map(chem => (
                          <SelectItem key={chem.id} value={chem.id.toString()}>
                            <div className="flex items-center justify-between w-full gap-6">
                              <span>{chem.name}</span>
                              <span className={`text-xs font-mono ml-auto ${chem.stock <= 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                                {chem.stock > 0 ? `Stock: ${chem.stock} ${chem.measurement_unit}` : 'No stock'}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {/* Show current stock badge under selected chemical */}
                    {selectedChem && (
                      <div className="flex items-center gap-2">
                        <Package className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          Current stock at {user?.qcc_locations?.name || 'your location'}:
                        </span>
                        <Badge variant={selectedChem.stock > 0 ? 'secondary' : 'destructive'} className="text-xs">
                          {selectedChem.stock} {selectedChem.measurement_unit}
                        </Badge>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs text-muted-foreground">Quantity Required</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          value={item.quantity}
                          onChange={e => handleItemChange(index, 'quantity', e.target.value)}
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Works Order No. (optional)</Label>
                        <Input
                          placeholder="W/O number"
                          value={item.works_order_no}
                          onChange={e => handleItemChange(index, 'works_order_no', e.target.value)}
                          className="mt-1"
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-4">
              <Label htmlFor="notes">Additional Notes (optional)</Label>
              <Textarea
                id="notes"
                placeholder="Any special instructions, urgency notes, or comments..."
                value={formData.notes}
                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
                className="resize-none mt-1"
              />
            </CardContent>
          </Card>

          <Button
            onClick={handleSubmitRequisition}
            disabled={isSubmitting}
            size="lg"
            className="w-full gap-2"
          >
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Submitting...</>
            ) : (
              <><ClipboardList className="h-4 w-4" /> Submit Requisition for Approval</>
            )}
          </Button>
        </div>

        {/* Sidebar: recent requisitions */}
        <div className="space-y-4">
          {/* Approval Workflow Guide - Admin only */}
          {user?.user_roles?.name === 'Admin' && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Approval Workflow</CardTitle>
                <CardDescription>
                  {user?.qcc_locations ? getWorkflowSummary(
                    user.qcc_locations.type?.toUpperCase() as any || 'HO',
                    user.department,
                    user.user_roles?.name
                  ) : 'How your requisition is routed'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2 text-sm">
                  {user && user.qcc_locations && (() => {
                    const locationType = user.qcc_locations.type?.toUpperCase() as any || 'HO'
                    const workflowSteps = getApprovalWorkflow(locationType, user.department, user.user_roles?.name)
                    
                    return workflowSteps.map((step) => (
                      <div key={step.stepNumber} className="flex items-start gap-2">
                        <div className="mt-0.5 h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                          {step.stepNumber}
                        </div>
                        <div>
                          <p className="font-medium">{step.title}</p>
                          <p className="text-xs text-muted-foreground">{step.description}</p>
                        </div>
                      </div>
                    ))
                  })()}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {user?.user_roles?.name && [
                  'Head Office Central Stores Keeper',
                  'Head Office Executive',
                  'Head Office Account Head',
                  'Head Office Head of Department',
                  'Head Office Authority',
                  'Admin',
                ].includes(user.user_roles.name)
                  ? 'All Requisitions'
                  : 'Your Requisitions'}
              </CardTitle>
              <CardDescription>
                {user?.user_roles?.name && [
                  'Head Office Central Stores Keeper',
                  'Head Office Executive',
                  'Head Office Account Head',
                  'Head Office Head of Department',
                  'Head Office Authority',
                  'Admin',
                ].includes(user.user_roles.name)
                  ? 'Latest submissions across all users'
                  : 'Recent submissions'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {requisitions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No requisitions yet</p>
              ) : (
                <div className="space-y-2">
                  {requisitions.map((req: any) => {
                    // 'issued' = new status after voucher generated; 'inactive' = legacy equivalent
                    const isIssued = req.status === 'issued' || req.status === 'inactive'
                    // Accept all approved status variants: Approved, approved, account_approved, ho_approved
                    const approvedStatuses = ['Approved', 'approved', 'account_approved', 'ho_approved']
                    const isApproved = approvedStatuses.includes(req.status) && !isIssued
                    const isPending = req.status === 'pending' || req.status === 'Pending'
                    const canEdit = isPending && req.requested_by === user?.id // Only creator can edit pending requisitions
                    const canIssue = user?.user_roles?.name && [
                      'Head Office Central Stores Keeper',
                      'Regional Store Keeper',
                    ].includes(user.user_roles.name)
                    
                    return (
                      <div
                        key={req.requisition_number}
                        className={`py-2 border-b last:border-0 transition-colors rounded
                          ${isApproved && canIssue ? 'hover:bg-accent/30 px-2 -mx-2 cursor-pointer' : ''}
                          ${isIssued ? 'opacity-60 px-2 -mx-2 bg-green-50 pointer-events-none' : ''}
                        `}
                        onClick={isApproved && canIssue && onStartIssuance ? () => onStartIssuance(req.id) : undefined}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <p className="font-mono text-xs font-semibold">{req.requisition_number}</p>
                            <p className="text-xs text-muted-foreground">
                              {req.officer_name ? `${req.officer_name} · ` : ''}{req.department} · {new Date(req.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async (e) => {
                                e.stopPropagation()
                                // Fetch requisition items from the database
                                const { data: reqItems } = await supabase
                                  .from('requisition_items')
                                  .select('*, chemicals(name)')
                                  .eq('requisition_id', req.id)
                                
                                const requisitionData = {
                                  requisition_number: req.requisition_number,
                                  created_at: req.created_at,
                                  officer_name: req.officer_name,
                                  officer_rank: req.officer_rank,
                                  department: req.department,
                                  status: req.status,
                                  items: (reqItems || []).map((item: any) => ({
                                    quantity: item.quantity_figures || item.quantity,
                                    quantity_figures: item.quantity_figures || item.quantity,
                                    quantity_words: item.quantity_words || '',
                                    description: item.chemicals?.name || item.description || '',
                                    chemical_name: item.chemicals?.name || item.description || '',
                                    stock_on_hand: item.stock_on_hand || '',
                                    works_order_no: item.works_order_no || '',
                                  })),
                                }
                                const pdf = generateRequisitionPDF(requisitionData)
                                downloadPDF(pdf, `Requisition-${req.requisition_number}.pdf`)
                              }}
                              className="h-6 w-6 p-0"
                              title="Download requisition"
                            >
                              <Download className="h-3 w-3" />
                            </Button>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async (e) => {
                                  e.stopPropagation()
                                  try {
                                    console.log("[v0] Loading requisition", req.id, "for editing")
                                    
                                    // Load pending requisition items for editing
                                    const { data: reqItems, error } = await supabase
                                      .from('requisition_items')
                                      .select('*, chemicals(id, name)')
                                      .eq('requisition_id', req.id)
                                    
                                    if (error) {
                                      console.error("[v0] Error loading requisition items:", error)
                                      toast({
                                        title: "Error",
                                        description: "Failed to load requisition for editing",
                                        variant: "destructive"
                                      })
                                      return
                                    }

                                    console.log("[v0] Loaded items:", reqItems)
                                    
                                    if (reqItems && reqItems.length > 0) {
                                      // Update form data with requisition details
                                      setFormData(prev => ({
                                        ...prev,
                                        officer_name: req.officer_name || prev.officer_name,
                                        officer_rank: req.officer_rank || prev.officer_rank,
                                        department: req.department || prev.department,
                                        notes: req.notes || prev.notes || '',
                                      }))
                                      
                                      // Map items to the form items structure
                                      const mappedItems = reqItems.map((item: any) => ({
                                        chemical_id: item.chemical_id?.toString() || '',
                                        quantity: item.quantity_figures?.toString() || item.quantity?.toString() || '',
                                        works_order_no: item.works_order_no || '',
                                      }))
                                      
                                      console.log("[v0] Setting items:", mappedItems)
                                      setItems(mappedItems)
                                      
                                      // Scroll to top to show form
                                      setTimeout(() => {
                                        window.scrollTo({ top: 0, behavior: 'smooth' })
                                      }, 100)
                                      
                                      toast({
                                        title: "Requisition Loaded",
                                        description: `${mappedItems.length} item(s) loaded for editing. Make changes and resubmit.`,
                                      })
                                    } else {
                                      toast({
                                        title: "No Items",
                                        description: "This requisition has no items to edit",
                                        variant: "destructive"
                                      })
                                    }
                                  } catch (err: any) {
                                    console.error("[v0] Exception loading requisition:", err)
                                    toast({
                                      title: "Error",
                                      description: err.message || "Failed to load requisition",
                                      variant: "destructive"
                                    })
                                  }
                                }}
                                className="h-6 px-2 text-xs"
                                title="Edit pending requisition"
                              >
                                Edit
                              </Button>
                            )}
                            {isIssued ? (
                              <Badge className="text-xs bg-green-100 text-green-800 border-green-300">
                                Issued
                              </Badge>
                            ) : (
                              <Badge variant={statusVariant(req.status)} className="text-xs capitalize">
                                {req.status}
                              </Badge>
                            )}
                          </div>
                        </div>
                        {/* Only show click-to-issue for approved (not yet issued) requisitions */}
                        {isApproved && canIssue && (
                          <Button
                            size="sm"
                            className="mt-2 w-full bg-green-600 hover:bg-green-700"
                            onClick={(e) => {
                              e.stopPropagation()
                              console.log("[v0] Start Chemical Issuance clicked for requisition:", req.id)
                              if (onStartIssuance) {
                                onStartIssuance(req.id)
                              }
                            }}
                          >
                            Start Chemical Issuance
                          </Button>
                        )}
                        {isIssued && (
                          <Button
                            size="sm"
                            disabled
                            className="mt-2 w-full"
                            variant="outline"
                          >
                            ✓ Chemical Issued
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
