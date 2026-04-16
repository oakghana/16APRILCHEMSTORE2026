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
import { Trash2, Plus, Loader2, Package, ClipboardList, Download, CheckCircle, Edit2, X, Save, Eye, Calculator as CalculatorIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { StoreIssueVoucherModal } from '@/components/store-issue-voucher-modal'
import { ConfirmChemicalReceiptModal } from '@/components/confirm-chemical-receipt-modal'
import { ChemicalQuantityCalculator } from '@/components/chemical-quantity-calculator'
import { QuantityCalculationHintSystem } from '@/components/quantity-calculation-hint-system'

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
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false)
  const [selectedRequisitionForIssuance, setSelectedRequisitionForIssuance] = useState<any>(null)
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false)
  const [selectedRequisitionForConfirm, setSelectedRequisitionForConfirm] = useState<any>(null)

  // Edit & Delete state
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingReq, setEditingReq] = useState<any>(null)
  const [editItems, setEditItems] = useState<any[]>([])
  const [editPurpose, setEditPurpose] = useState('immediate_use')
  const [editNotes, setEditNotes] = useState('')
  const [isEditItemsLoading, setIsEditItemsLoading] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null)
  const [isDeletingReq, setIsDeletingReq] = useState(false)
  const [selectedReqForView, setSelectedReqForView] = useState<any>(null)

  // Calculator state
  const [calculatorModalOpen, setCalculatorModalOpen] = useState(false)
  const [activeCalculatorItemIndex, setActiveCalculatorItemIndex] = useState<number | null>(null)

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

  const normalizePurpose = (purpose: string) => {
    // Older DB constraints only allow immediate_use/another_store.
    return purpose === 'stock_replenish' ? 'immediate_use' : purpose
  }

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

  // ── Fetch all active chemicals, with stock levels at user's location ──
  const fetchChemicalsWithStock = useCallback(async (locationId: number | null) => {
    // Always fetch all active chemicals — users may request any chemical
    const { data: chems, error } = await supabase
      .from('chemicals')
      .select('id, name, measurement_unit')
      .eq('active', true)
      .order('name')

    if (error || !chems) {
      setChemicals([])
      return
    }

    // Optionally enrich with current stock at user's location (informational only)
    let stockMap: Record<number, number> = {}
    if (locationId) {
      const { data: stock } = await supabase
        .from('chemical_stock')
        .select('chemical_id, current_stock')
        .eq('location_id', locationId)

      ;(stock || []).forEach((s: any) => {
        stockMap[s.chemical_id] = s.current_stock
      })
    }

    setChemicals(
      chems.map((c: any) => ({
        id: c.id,
        name: c.name,
        measurement_unit: c.measurement_unit || '',
        stock: stockMap[c.id] ?? 0,
      }))
    )
  }, [])

  const fetchLocations = useCallback(async () => {
    const { data } = await supabase
      .from('qcc_locations')
      .select('*')
      .eq('active', true)
      .order('name')
    setLocations(data || [])
  }, [])

  const fetchMyRequisitions = useCallback(async (userId: number) => {
    try {
      const params = new URLSearchParams({
        userId: String(userId),
        hoTracker: 'false',
      })
      params.set('_ts', String(Date.now()))
      const res = await fetch(`/api/requisitions/list?${params}`, { cache: 'no-store' })
      const raw = await res.text()
      let json: any = { data: [] }
      try {
        json = raw ? JSON.parse(raw) : { data: [] }
      } catch {
        json = { data: [], error: raw || 'Invalid response from requisitions API' }
      }
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to fetch requisitions')
      }
      // API returns { data: [...], count: N }
      const rows = Array.isArray(json) ? json : (json.data || [])
      setRequisitions(rows.filter((req: any) => String(req.requested_by) === String(userId)))
    } catch (err) {
      console.error('[v0] fetchMyRequisitions error:', err)
      setRequisitions([])
    }
  }, [])

  const fetchRequisitions = useCallback(async (userId: number) => {
    fetchMyRequisitions(userId)
  }, [fetchMyRequisitions])

  // Load user from localStorage on mount — no Supabase round-trip needed
  useEffect(() => {
    const stored = localStorage.getItem('qcc_user')
    if (!stored) return
    try {
      const parsed = JSON.parse(stored)
      setUser(parsed)
      setFormData(prev => ({
        ...prev,
        officer_name: parsed.full_name || prev.officer_name,
        officer_rank: parsed.user_roles?.name || parsed.department || prev.officer_rank,
        department: parsed.department || prev.department,
      }))
    } catch {}
  }, [])

  useEffect(() => {
    if (!user) return
    fetchChemicalsWithStock(user.location_id || null)
    fetchRequisitions(user.id)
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
  // Current chains:
  //   REGIONAL: RM → Regional Store Keeper → Staff confirmation
  //   DISTRICT/ZONAL: District Officer OR Zonal Officer/Head OR Regional Manager → District/Zonal issuance
  //   HO (non-Accounts staff): HOD → HO Executive → HO Account Head → HO CSK issues
  //   HO (Accounts/CSK staff): HO Executive → HO Account Head → HO CSK issues
  const routeApprovals = async (requisitionId: number, locationId: number) => {
    try {
      const { data: locData } = await supabase
        .from('qcc_locations')
        .select('type, region_id, zone_id')
        .eq('id', locationId)
        .maybeSingle()

      const locType = String(locData?.type || '').trim().toLowerCase()
      const isRegionalFlow = locType === 'region' || locType.includes('regional')
      const isDistrictOrZonalFlow = locType.includes('district') || locType.includes('zonal') || locType.includes('zone')

      if (isRegionalFlow) {
        await supabase.from('request_and_approval_workflow').insert({
          request_type: 'regional_requisition',
          requester_id: user?.id,
          requester_role: user?.user_roles?.name || '',
          requester_location_id: locationId,
          location_type: 'regional',
          request_details: { requisition_id: requisitionId },
          status: 'pending',
        })

        const [rmRole, rskRole] = await Promise.all([
          supabase.from('user_roles').select('id').eq('name', 'Regional Manager').maybeSingle(),
          supabase.from('user_roles').select('id').eq('name', 'Regional Store Keeper').maybeSingle(),
        ])

        if (rmRole.data?.id) {
          let rmQuery = supabase.from('qcc_users').select('id').eq('role_id', rmRole.data.id)
          rmQuery = locData?.region_id ? rmQuery.eq('region_id', locData.region_id) : rmQuery.eq('location_id', locationId)
          const { data: rmUsers } = await rmQuery

          for (const rmUser of rmUsers || []) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: rmUser.id,
              approval_type: 'regional_manager',
              status: 'pending',
            })
          }
        }

        if (rskRole.data?.id) {
          let rskQuery = supabase.from('qcc_users').select('id').eq('role_id', rskRole.data.id)
          rskQuery = locData?.region_id ? rskQuery.eq('region_id', locData.region_id) : rskQuery.eq('location_id', locationId)
          const { data: rskUsers } = await rskQuery

          for (const rskUser of rskUsers || []) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: rskUser.id,
              approval_type: 'regional_storekeeper',
              status: 'waiting',
            })
          }
        }

      } else if (isDistrictOrZonalFlow) {
        await supabase.from('request_and_approval_workflow').insert({
          request_type: 'district_requisition',
          requester_id: user?.id,
          requester_role: user?.user_roles?.name || '',
          requester_location_id: locationId,
          location_type: locType.includes('zonal') ? 'zonal' : 'district',
          request_details: { requisition_id: requisitionId, approval_scope: 'district_zonal_regional' },
          status: 'pending',
        })

        const [{ data: doRole }, { data: rmRole }, { data: zonalRoles }] = await Promise.all([
          supabase.from('user_roles').select('id').eq('name', 'District Officer').maybeSingle(),
          supabase.from('user_roles').select('id').eq('name', 'Regional Manager').maybeSingle(),
          supabase.from('user_roles').select('id').in('name', ['Zonal Officer', 'Zonal Head']),
        ])

        if (doRole?.id) {
          const { data: doUsers } = await supabase
            .from('qcc_users')
            .select('id')
            .eq('role_id', doRole.id)
            .eq('location_id', locationId)

          for (const doUser of doUsers || []) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: doUser.id,
              approval_type: 'district_officer',
              status: 'pending',
            })
          }
        }

        const zonalRoleIds = (zonalRoles || []).map((role: any) => role.id).filter(Boolean)
        if (zonalRoleIds.length > 0) {
          let zonalQuery = supabase.from('qcc_users').select('id').in('role_id', zonalRoleIds)
          if (locData?.zone_id) {
            zonalQuery = zonalQuery.eq('zone_id', locData.zone_id)
          }
          const { data: zonalUsers } = await zonalQuery

          for (const zonalUser of zonalUsers || []) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: zonalUser.id,
              approval_type: 'zonal_officer',
              status: 'pending',
            })
          }
        }

        if (rmRole?.id) {
          let rmQuery = supabase.from('qcc_users').select('id').eq('role_id', rmRole.id)
          rmQuery = locData?.region_id ? rmQuery.eq('region_id', locData.region_id) : rmQuery
          const { data: rmUsers } = await rmQuery

          for (const rmUser of rmUsers || []) {
            await supabase.from('approval_queue').insert({
              requisition_id: requisitionId,
              approver_id: rmUser.id,
              approval_type: 'regional_manager',
              status: 'pending',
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

  // ── Edit & Delete handlers ─────────────────────────────────────────────
  const openEditModal = async (req: any) => {
    setEditingReq(req)
    setEditPurpose(req.purpose || 'immediate_use')
    setEditNotes(req.notes || '')
    setEditItems([]) // Reset items first so loading state is visible
    setIsEditItemsLoading(true)
    
    try {
      // Ensure chemicals are loaded for the dropdown
      if (chemicals.length === 0) {
        await fetchChemicalsWithStock(user?.location_id || null)
      }

      const mapItemsForEdit = (sourceItems: any[]) => sourceItems.map((it: any) => {
        const chemical = it.chemical || it.chemicals || null
        return {
          chemical_id: String(it.chemical_id ?? chemical?.id ?? ''),
          quantity: String(it.quantity_figures ?? it.quantity_required_figures ?? it.quantity_required ?? 0),
          unit_type: chemical?.measurement_unit || '',
          works_order_no: it.works_order_no || '',
          chemical_name: chemical?.name || it.description || `Chemical ${it.chemical_id}`,
          measurement_unit: chemical?.measurement_unit || '',
        }
      })

      // Prefer the already-loaded requisition items from the API response.
      const preloadedItems = Array.isArray(req?.requisition_items) ? req.requisition_items : []
      if (preloadedItems.length > 0) {
        setEditItems(mapItemsForEdit(preloadedItems))
        setIsEditItemsLoading(false)
        setEditModalOpen(true)
        return
      }
      
      // Fetch existing items for this requisition
      const { data: existingItems, error } = await supabase
        .from('requisition_items')
        .select(`
          id,
          chemical_id,
          quantity_figures,
          quantity_words,
          description,
          works_order_no,
          chemicals!requisition_items_chemical_id_fkey(id, name, measurement_unit)
        `)
        .eq('requisition_id', req.id)
      
      if (error) {
        const errorMsg = error?.message || JSON.stringify(error) || 'Unknown error fetching items'
        console.error('Error fetching items:', errorMsg)
        toast.error('Failed to load requisition items: ' + errorMsg)
        setIsEditItemsLoading(false)
        return
      }
      
      const mappedItems = mapItemsForEdit(existingItems || [])

      if (mappedItems.length > 0) {
        setEditItems(mappedItems)
      } else {
        setEditItems([{ chemical_id: '', quantity: '', works_order_no: '' }])
      }
      
      // Only open modal AFTER items are loaded
      setIsEditItemsLoading(false)
      setEditModalOpen(true)
    } catch (err) {
      console.error('Error in openEditModal:', err)
      toast.error('Failed to load requisition for editing')
      setEditItems([{ chemical_id: '', quantity: '', works_order_no: '' }])
      setIsEditItemsLoading(false)
    }
  }

  const handleSaveEdit = async () => {
    if (!editingReq) return
    const activeItems = editItems.filter(i => i.chemical_id && Number(i.quantity) > 0)
    if (activeItems.length === 0) {
      toast.error('Add at least one chemical item with a valid quantity')
      return
    }
    if (isEditItemsLoading || !editItems || editItems.length === 0) {
      toast.error('Please wait for requisition items to finish loading')
      return
    }

    setIsSavingEdit(true)
    try {
      // Call the improved API endpoint
      const response = await fetch('/api/requisitions/edit', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requisition_id: editingReq.id,
          items: activeItems.map(item => ({
            chemical_id: parseInt(item.chemical_id),
            quantity: parseFloat(item.quantity),
            works_order_no: item.works_order_no || null,
            stock_on_hand: chemicals.find(c => c.id === parseInt(item.chemical_id))?.stock ?? 0,
          })),
          purpose: normalizePurpose(editPurpose),
          notes: editNotes,
          edited_by_id: user.id,
        }),
      })

      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save changes')
      }

      toast.success(`Requisition ${editingReq.requisition_number} updated successfully`)
      setEditModalOpen(false)
      setEditingReq(null)
      
      // Refresh the requisitions list
      fetchMyRequisitions(user.id)
    } catch (err: any) {
      toast.error('Failed to save changes: ' + (err?.message || 'Unknown error'))
      console.error('Edit error:', err)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleDeleteRequisition = async (reqId: number, reqNumber: string) => {
    setIsDeletingReq(true)
    try {
      // Only allow deleting if the requisition is pending and belongs to the user
      const { data: req, error: fetchError } = await supabase
        .from('chemical_requisitions')
        .select('status, requested_by')
        .eq('id', reqId)
        .single()

      if (fetchError || !req) {
        throw new Error('Requisition not found')
      }

      if (req.status !== 'pending') {
        toast.error('Only pending requisitions can be deleted')
        return
      }

      if (req.requested_by !== user?.id) {
        toast.error('You can only delete your own requisitions')
        return
      }

      // Delete items first, then the requisition
      await supabase.from('requisition_items').delete().eq('requisition_id', reqId)
      const { error } = await supabase.from('chemical_requisitions').delete().eq('id', reqId)
      if (error) throw error
      
      toast.success(`Requisition ${reqNumber} deleted`)
      setDeleteConfirmId(null)
      fetchMyRequisitions(user.id)
    } catch (err: any) {
      toast.error('Failed to delete: ' + (err?.message || 'Unknown error'))
      console.error('Delete error:', err)
    } finally {
      setIsDeletingReq(false)
    }
  }

  // Download requisition as PDF (HTML format for now - can print to PDF)
  const downloadRequisitionPDF = async (req: any) => {
    try {
      const logoUrl = `${window.location.origin}/logo-chemstore.png`
      let items = (req.requisition_items || req.items || []).slice() || []
      let queryError: any = null

      if (!items.length) {
        const { data, error } = await supabase
          .from('requisition_items')
          .select(`
            id,
            chemical_id,
            quantity_figures,
            quantity,
            quantity_required,
            quantity_required_figures,
            quantity_requested,
            description,
            unit_type,
            chemical:chemical_id(id, name, measurement_unit),
            chemicals:chemical_id(id, name, measurement_unit)
          `)
          .eq('requisition_id', req.id)

        if (error) {
          queryError = error
          console.error('Error fetching requisition items:', error)
        }

        if (data && data.length) {
          items = data
        }
      }

      const itemRows = items && items.length > 0
        ? items.map((item: any, idx: number) => {
            const chemicalName = item.chemical?.name || item.chemicals?.name || item.chemical_name || item.description || 'Unknown Chemical'
            const chemicalUnit = item.chemical?.measurement_unit || item.chemicals?.measurement_unit || item.unit_type || 'Units'
            const quantityValue = item.quantity_figures || item.quantity || item.quantity_required || item.quantity_required_figures || item.quantity_requested || 0

            return `
              <tr>
                <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">${idx + 1}</td>
                <td style="padding: 10px; border: 1px solid #ddd;">${chemicalName}</td>
                <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">${quantityValue}</td>
                <td style="padding: 10px; border: 1px solid #ddd; text-align: center;">${chemicalUnit}</td>
              </tr>
            `
          }).join('')
        : `<tr><td colspan="4" style="padding: 10px; border: 1px solid #ddd; text-align: center; color: #666;">No items found</td></tr>`

      // Get requester name from nested data or fallback
      const requesterName = req.officer_name || req.qcc_users?.full_name || user?.full_name || 'Unknown'
      const requesterRank = req.officer_rank || ''

      const htmlContent = `
<!DOCTYPE html>
<html>
  <head>
    <title>Chemical Requisition - ${req.requisition_number}</title>
    <meta charset="UTF-8">
    <style>
      @media print {
        body { margin: 0; padding: 20px; }
        .no-print { display: none; }
      }
      body { 
        font-family: 'Segoe UI', Arial, sans-serif; 
        margin: 0; 
        padding: 30px; 
        color: #333; 
        background: #fff;
        line-height: 1.5;
      }
      .header { 
        border-bottom: 3px solid #2c5530; 
        padding-bottom: 15px; 
        margin-bottom: 25px; 
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .header img {
        width: 68px;
        height: 68px;
        object-fit: contain;
      }
      .header h1 { 
        margin: 0 0 5px 0; 
        font-size: 26px; 
        color: #2c5530;
      }
      .header .ref { 
        color: #666; 
        font-size: 14px;
      }
      .requisition-details { 
        display: grid; 
        grid-template-columns: 1fr 1fr; 
        gap: 25px; 
        margin-bottom: 25px; 
        background: #f9f9f9;
        padding: 20px;
        border-radius: 8px;
      }
      .detail { margin-bottom: 12px; }
      .label { 
        font-weight: 600; 
        color: #555; 
        font-size: 11px; 
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .value { 
        font-size: 15px; 
        margin-top: 3px; 
        color: #222;
      }
      .section-title {
        font-size: 16px;
        font-weight: 600;
        color: #2c5530;
        margin-bottom: 10px;
        padding-bottom: 5px;
        border-bottom: 1px solid #ddd;
      }
      table { 
        width: 100%; 
        border-collapse: collapse; 
        margin: 10px 0 25px 0; 
      }
      th { 
        background: #2c5530; 
        color: white;
        padding: 12px 10px; 
        text-align: left; 
        font-weight: 600; 
        font-size: 13px;
      }
      td { 
        padding: 10px; 
        border: 1px solid #ddd; 
      }
      tbody tr:nth-child(even) { background: #f9f9f9; }
      .footer { 
        margin-top: 40px; 
        padding-top: 15px;
        border-top: 1px solid #ddd;
        font-size: 11px; 
        color: #888; 
      }
      .print-btn {
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 10px 20px;
        background: #2c5530;
        color: white;
        border: none;
        border-radius: 5px;
        cursor: pointer;
        font-size: 14px;
      }
      .print-btn:hover { background: #1e3d21; }
    </style>
  </head>
  <body>
    <button class="print-btn no-print" onclick="window.print()">Print / Save as PDF</button>
    
    <div class="header">
      <img src="${logoUrl}" alt="QCC Chemstore Logo" />
      <div>
        <h1>Chemical Requisition</h1>
        <p class="ref">Reference: ${req.requisition_number}</p>
      </div>
    </div>
    
    <div class="requisition-details">
      <div>
        <div class="detail">
          <div class="label">Requisition Number</div>
          <div class="value">${req.requisition_number}</div>
        </div>
        <div class="detail">
          <div class="label">Status</div>
          <div class="value" style="text-transform: capitalize;">${(req.status || 'pending').replace(/_/g, ' ')}</div>
        </div>
        <div class="detail">
          <div class="label">Department</div>
          <div class="value">${req.department || 'N/A'}</div>
        </div>
      </div>
      <div>
        <div class="detail">
          <div class="label">Date Submitted</div>
          <div class="value">${new Date(req.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
        </div>
        <div class="detail">
          <div class="label">Submitted By</div>
          <div class="value">${requesterName}${requesterRank ? ` (${requesterRank})` : ''}</div>
        </div>
        <div class="detail">
          <div class="label">Purpose</div>
          <div class="value">${req.purpose || 'N/A'}</div>
        </div>
      </div>
    </div>

    <div class="section-title">Requested Items</div>
    <table>
      <thead>
        <tr>
          <th style="width: 60px; text-align: center;">#</th>
          <th>Chemical Name</th>
          <th style="width: 150px; text-align: center;">Quantity</th>
          <th style="width: 100px; text-align: center;">Unit</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
    </table>

    <div class="footer">
      <p>Generated on ${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
      <p>This is a system-generated document from QCC CHEMSTORE.</p>
      <p style="margin-top: 10px;"><strong>Tip:</strong> Click "Print / Save as PDF" or use Ctrl+P to save this as a PDF file.</p>
    </div>
  </body>
</html>
      `

      // Create blob and download as HTML (user can print to PDF)
      const blob = new Blob([htmlContent], { type: 'text/html' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${req.requisition_number}.html`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast.success('Requisition downloaded - Open the file and click Print to save as PDF')
    } catch (err) {
      console.error('PDF download error:', err)
      toast.error('Failed to download requisition')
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
            purpose: normalizePurpose(formData.purpose),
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
        fetchMyRequisitions(user.id)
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
                  <SelectItem value="stock_replenish">Stock replenishment</SelectItem>
                  <SelectItem value="another_store">Transfer to another store</SelectItem>
                </SelectContent>
              </Select>

              {formData.purpose === 'another_store' && (
                <Select value={formData.target_store_id} onValueChange={v => setFormData({ ...formData, target_store_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select target store" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map(loc => (
                      <SelectItem key={loc.id} value={String(loc.id)}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Chemical Items *</CardTitle>
              <CardDescription>
                Select any chemical to request. Stock levels shown are for reference only. The approval workflow will proceed regardless of stock, and the final issuance decision is made by the storekeeper.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {items.map((item, idx) => {
                const selectedChem = chemicals.find(c => String(c.id) === item.chemical_id)
                const sortedChemicals = [...chemicals].sort((a, b) => a.name.localeCompare(b.name))

                return (
                  <div key={idx} className="flex gap-4 items-end border-b pb-4 last:border-0">
                    <div className="flex-1">
                      <Label htmlFor={`chem-${idx}`} className="text-sm mb-1 block">Chemical</Label>
                      <Select value={item.chemical_id} onValueChange={v => handleItemChange(idx, 'chemical_id', v)}>
                        <SelectTrigger id={`chem-${idx}`}>
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {sortedChemicals.length > 0 ? (
                            sortedChemicals.map(chem => (
                              <SelectItem key={chem.id} value={String(chem.id)}>
                                {chem.name}
                                {chem.stock > 0
                                  ? ` — Stock: ${chem.stock} ${chem.measurement_unit}`
                                  : ' — No stock'}
                              </SelectItem>
                            ))
                          ) : (
                            <div className="px-2 py-3 text-sm text-muted-foreground text-center">
                              No chemicals available at your location
                            </div>
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="w-24">
                      <Label htmlFor={`qty-${idx}`} className="text-sm mb-1 block">Qty</Label>
                      <div className="flex gap-2">
                        <Input
                          id={`qty-${idx}`}
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                          placeholder="Qty"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 w-9 p-0 flex-shrink-0"
                          title="Use calculator to determine quantity"
                          onClick={() => {
                            setActiveCalculatorItemIndex(idx)
                            setCalculatorModalOpen(true)
                          }}
                        >
                          <CalculatorIcon className="h-4 w-4" />
                        </Button>
                      </div>
                      {selectedChem && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {selectedChem.stock > 0 ? `Stock: ${selectedChem.stock} ${selectedChem.measurement_unit}` : 'No stock currently'}
                        </p>
                      )}
                    </div>

                    <div className="w-32">
                      <Label htmlFor={`wono-${idx}`} className="text-sm mb-1 block">Works Order #</Label>
                      <Input
                        id={`wono-${idx}`}
                        value={item.works_order_no}
                        onChange={e => handleItemChange(idx, 'works_order_no', e.target.value)}
                        placeholder="Optional"
                      />
                    </div>

                    {items.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveItem(idx)}
                        className="h-9 w-9 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )
              })}

              <Button variant="outline" size="sm" onClick={handleAddItem} className="gap-2">
                <Plus className="h-4 w-4" />
                Add Item
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={formData.notes}
                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Any special instructions or notes..."
                className="min-h-24"
              />
            </CardContent>
          </Card>

          <Button onClick={handleSubmitRequisition} disabled={isSubmitting} size="lg" className="w-full">
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Package className="h-4 w-4 mr-2" />
                Submit Requisition
              </>
            )}
          </Button>
        </div>

        {/* Your Requisitions Sidebar */}
        <div>
          <Card className="sticky top-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Your Requisitions</CardTitle>
              <CardDescription>View and manage your pending requests</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-96 overflow-y-auto">
              {requisitions && requisitions.length > 0 ? (
                <div className="space-y-2">
                  {requisitions.slice(0, 20).map((req: any) => {
                    const approvedStatuses = ['Approved', 'approved', 'account_approved', 'ho_approved']
                    const isApproved = approvedStatuses.includes(req.status)
                    const isIssued = req.status === 'issued' || req.status === 'inactive'
                    const isConfirmed = req.receipt_confirmed === true
                    const isRequester = String(req.requested_by) === String(user?.id)
                    const isIssuingStoreKeeper =
                      (req.regional_store_keeper_id && String(req.regional_store_keeper_id) === String(user?.id)) ||
                      (req.district_store_keeper_id && String(req.district_store_keeper_id) === String(user?.id))
                    const canConfirmReceipt = isIssued && !isConfirmed && isRequester && !isIssuingStoreKeeper
                    const canIssue = isApproved && !isIssued && !isConfirmed
                    const canEdit = String(req.status).toLowerCase() === 'pending' && isRequester

                    const shouldRenderIssueButton = [
                      'Head Office Central Stores Keeper',
                      'Regional Store Keeper',
                      'District Store Keeper',
                      'District Officer',
                      'Zonal Officer',
                    ].includes(user?.user_roles?.name)

                    return (
                      <div
                        key={req.requisition_number}
                        className={`py-3 px-3 -mx-3 border-b last:border-0 transition-colors rounded
                          ${canEdit ? 'hover:bg-amber-50/60 cursor-default' : ''}
                          ${isApproved && canIssue && shouldRenderIssueButton ? 'hover:bg-accent/30 cursor-pointer' : ''}
                          ${canConfirmReceipt ? 'hover:bg-blue-50 cursor-pointer border-b border-blue-200' : ''}
                          ${isConfirmed ? 'opacity-60 bg-green-50' : ''}
                        `}
                        onClick={isApproved && canIssue && shouldRenderIssueButton ? () => {
                          setSelectedRequisitionForIssuance(req)
                          setIsVoucherModalOpen(true)
                        } : canConfirmReceipt ? () => {
                          setSelectedRequisitionForConfirm(req)
                          setIsConfirmModalOpen(true)
                        } : undefined}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-mono text-xs font-semibold truncate">{req.requisition_number}</p>
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {req.department} · {new Date(req.created_at).toLocaleDateString()}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge 
                                variant={
                                  req.status === 'pending' ? 'secondary' :
                                  isApproved ? 'default' :
                                  req.status === 'rejected' ? 'destructive' :
                                  req.status === 'issued' ? 'outline' :
                                  'secondary'
                                }
                                className="text-xs"
                              >
                                {isConfirmed
                                  ? 'Confirmed'
                                  : req.status === 'pending'
                                    ? 'Pending'
                                    : isApproved
                                      ? 'Approved'
                                      : req.status === 'rejected'
                                        ? 'Rejected'
                                        : req.status === 'issued'
                                          ? 'Issued'
                                          : req.status}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {/* View button: always available */}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-primary hover:bg-accent"
                              title="View requisition details"
                              onClick={(e) => { 
                                e.stopPropagation()
                                setSelectedReqForView(req)
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {/* PDF download button: always available */}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-red-600 hover:bg-red-50"
                              title="Download as PDF"
                              onClick={(e) => { 
                                e.stopPropagation()
                                downloadRequisitionPDF(req)
                              }}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                            {/* Edit button: only available when status is "pending" */}
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-blue-600 hover:bg-blue-50"
                                title="Edit requisition"
                                onClick={(e) => { 
                                  e.stopPropagation()
                                  openEditModal(req)
                                }}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {/* Delete button: only for own pending requests */}
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-600 hover:bg-red-50"
                                title="Delete requisition"
                                onClick={(e) => { 
                                  e.stopPropagation()
                                  setDeleteConfirmId(req.id)
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No requisitions yet. Submit one above to get started.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Store Issue Voucher Modal — opens directly with all requisition data auto-populated */}
      <StoreIssueVoucherModal
        open={isVoucherModalOpen}
        onOpenChange={(open) => {
          setIsVoucherModalOpen(open)
          if (!open) setSelectedRequisitionForIssuance(null)
        }}
        requisition={selectedRequisitionForIssuance}
        onIssuanceComplete={() => {
          setIsVoucherModalOpen(false)
          setSelectedRequisitionForIssuance(null)
          if (user?.id) {
            fetchMyRequisitions(user.id)
          }
        }}
      />

      {/* Confirm Chemical Receipt Modal */}
      <ConfirmChemicalReceiptModal
        open={isConfirmModalOpen}
        onOpenChange={(open) => {
          setIsConfirmModalOpen(open)
          if (!open) setSelectedRequisitionForConfirm(null)
        }}
        requisition={selectedRequisitionForConfirm}
        onConfirmationComplete={() => {
          setIsConfirmModalOpen(false)
          setSelectedRequisitionForConfirm(null)
          if (user?.id) {
            fetchMyRequisitions(user.id)
          }
        }}
      />

      {/* ── Edit Requisition Modal ─────────────────────────────────── */}
      <Dialog open={editModalOpen && !isEditItemsLoading} onOpenChange={(o) => { if (!o) { setEditModalOpen(false); setEditingReq(null); setIsEditItemsLoading(false) } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit2 className="h-4 w-4" />
              Edit Requisition — {editingReq?.requisition_number}
            </DialogTitle>
            <DialogDescription>
              Update the chemical items, purpose, or notes. Only pending requisitions can be edited.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Purpose */}
            <div className="space-y-1.5">
              <Label>Purpose</Label>
              <Select value={editPurpose} onValueChange={setEditPurpose}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="immediate_use">For immediate use</SelectItem>
                  <SelectItem value="stock_replenish">Stock replenishment</SelectItem>
                  <SelectItem value="another_store">Transfer to another store</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Chemical Items */}
            <div className="space-y-2">
              <Label>Chemical Items</Label>
              {isEditItemsLoading && (
                <div className="rounded-md border p-3 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading selected chemical items...
                </div>
              )}
              {editItems.map((item, idx) => {
                const selectedChem = chemicals.find(c => String(c.id) === String(item.chemical_id))
                const selectedChemicalLabel = selectedChem
                  ? `${selectedChem.name} (Stock: ${selectedChem.stock} ${selectedChem.measurement_unit})`
                  : item.chemical_name
                    ? `${item.chemical_name}${item.measurement_unit ? ` (${item.measurement_unit})` : ''} (Selected in requisition)`
                    : null
                return (
                  <div key={idx} className="flex gap-3 items-end border rounded-md p-3">
                    <div className="flex-1 space-y-1">
                      <Label className="text-xs text-muted-foreground">Chemical</Label>
                      <Select
                        value={String(item.chemical_id)}
                        onValueChange={(v) => {
                          const updated = [...editItems]
                          updated[idx].chemical_id = v
                          setEditItems(updated)
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {!selectedChem && item.chemical_id && selectedChemicalLabel && (
                            <SelectItem value={item.chemical_id}>{selectedChemicalLabel}</SelectItem>
                          )}
                          {chemicals.length > 0 ? (
                            chemicals.map(c => (
                              <SelectItem key={c.id} value={String(c.id)}>
                                {c.name} (Stock: {c.stock} {c.measurement_unit})
                              </SelectItem>
                            ))
                          ) : (
                            <div className="px-2 py-1.5 text-xs text-muted-foreground text-center pointer-events-none">
                              No chemicals available - Please wait for chemicals to load
                            </div>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-24 space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        Qty {selectedChem ? `(${selectedChem.measurement_unit})` : ''}
                      </Label>
                      <Input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => {
                          const updated = [...editItems]
                          updated[idx].quantity = e.target.value
                          setEditItems(updated)
                        }}
                        placeholder="0"
                      />
                    </div>
                    <div className="w-28 space-y-1">
                      <Label className="text-xs text-muted-foreground">Works Order #</Label>
                      <Input
                        value={item.works_order_no}
                        onChange={(e) => {
                          const updated = [...editItems]
                          updated[idx].works_order_no = e.target.value
                          setEditItems(updated)
                        }}
                        placeholder="Optional"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 w-9 p-0 text-muted-foreground hover:text-red-600 flex-shrink-0"
                      onClick={() => setEditItems(editItems.filter((_, i) => i !== idx))}
                      disabled={editItems.length === 1}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => setEditItems([...editItems, { chemical_id: '', quantity: '', works_order_no: '' }])}
              >
                <Plus className="h-4 w-4" />
                Add Item
              </Button>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Any special instructions or notes..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditModalOpen(false); setEditingReq(null) }} disabled={isSavingEdit}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isSavingEdit || isEditItemsLoading} className="gap-2">
              {isSavingEdit ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Saving...</>
              ) : (
                <><Save className="h-4 w-4" /> Save Changes</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation Dialog ─────────────────────────────── */}
      <Dialog open={deleteConfirmId !== null} onOpenChange={(o) => { if (!o) setDeleteConfirmId(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Requisition</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete this requisition? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)} disabled={isDeletingReq}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isDeletingReq}
              onClick={() => {
                const req = requisitions.find((r: any) => r.id === deleteConfirmId)
                if (req) handleDeleteRequisition(req.id, req.requisition_number)
              }}
            >
              {isDeletingReq ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Deleting...</> : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Chemical Quantity Calculator Modal ──────────────────────── */}
      <Dialog open={calculatorModalOpen} onOpenChange={setCalculatorModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Chemical Quantity Calculator</DialogTitle>
            <DialogDescription>
              Calculate the exact amount of chemical needed based on room dimensions and preparation rate
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <ChemicalQuantityCalculator
              onQuantityCalculated={(quantity, unit) => {
                if (activeCalculatorItemIndex !== null) {
                  // Auto-populate the quantity field
                  const rounded = Math.ceil(quantity * 100) / 100 // Round up to 2 decimals
                  handleItemChange(activeCalculatorItemIndex, 'quantity', String(rounded))
                  setCalculatorModalOpen(false)
                  toast.success(`Quantity updated to ${rounded} ${unit}`)
                }
              }}
              showIntegration={true}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
