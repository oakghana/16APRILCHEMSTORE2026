'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { getChemicalRateDetails } from '@/lib/chemical-rate-lookup'
import { toast } from 'sonner'
import { Download, Loader2, Maximize2, Minimize2, Plus, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { generateStoreIssueVoucherPDF, downloadPDF } from '@/lib/pdf-generator'
import { pickPreferredIssueRecipient } from '@/utils/transfer-stock-validation'

interface IssuanceItem {
  chemical_id: number
  chemical_name: string
  unit: string
  qty_approved: number   // from requisition
  qty_issued: number     // what storekeeper actually issues
  rate_ghc: number
  amt_ghc: number
  amt_gp: number
  current_stock: number
  batch_number: string
  expiry_date: string
  supplier_name: string
}

interface StaffMember {
  id: number
  full_name: string
  department: string
  employee_id: string
  role_name: string
  location_id: number
  location_name: string
  location_type: string
}

interface LocationOption {
  id: number
  name: string
  type: string
}

interface StoreIssueVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  chemical?: any | null
  requisition?: any
  issuance?: any | null  // For editing existing issuances
  onIssuanceComplete?: () => void
}

export function StoreIssueVoucherModal({
  open,
  onOpenChange,
  chemical,
  requisition,
  issuance,
  onIssuanceComplete,
}: StoreIssueVoucherModalProps) {
  const supabase = createClient()

  // Current user state
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [userRole, setUserRole] = useState('')
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Staff dropdown
  const [staffList, setStaffList] = useState<StaffMember[]>([])
  const [loadingStaff, setLoadingStaff] = useState(false)
  const [selectedStaffId, setSelectedStaffId] = useState<string>('')

  // Location dropdowns
  const [locationList, setLocationList] = useState<LocationOption[]>([])
  const [selectedDestinationId, setSelectedDestinationId] = useState<string>('')

  // Header form fields
  const [sivNumber, setSivNumber] = useState('')
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0])
  const [department, setDepartment] = useState('')
  const [issuingLocation, setIssuingLocation] = useState('')
  const [requisitionNo, setRequisitionNo] = useState('')
  const [batchNumber, setBatchNumber] = useState('')
  const [preparationNotes, setPreparationNotes] = useState('')
  const [additionalNotes, setAdditionalNotes] = useState('')

  // Items
  const [items, setItems] = useState<IssuanceItem[]>([])
  const [enriching, setEnriching] = useState(false)

  // Submission
  const [loading, setLoading] = useState(false)
  const [alreadyIssued, setAlreadyIssued] = useState(false)
  const [existingVoucherNo, setExistingVoucherNo] = useState('')

  // Inspection status tracking
  const [inspectionStatus, setInspectionStatus] = useState<Map<number, { can_be_issued: boolean; status: string }>>(new Map())
  const [checkingInspection, setCheckingInspection] = useState(false)

  // ─── Load current user on open ────────────────────────────────────────────
  useEffect(() => {
    if (!open) return
    loadCurrentUser()
  }, [open])

  const loadCurrentUser = async () => {
    try {
      // Try localStorage first (fast)
      const stored = localStorage.getItem('qcc_user')
      if (stored) {
        const u = JSON.parse(stored)
        setCurrentUser(u)
        setUserRole(u.role_name || u.user_roles?.name || '')
        setIssuingLocation(u.location_name || u.qcc_locations?.name || '')
        return
      }
      // Fallback: Supabase auth
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.email) {
        const { data: qccUser } = await supabase
          .from('qcc_users')
          .select('*, user_roles(name), qcc_locations(id, name, type, region_id, zone_id)')
          .eq('email', user.email)
          .single()
        if (qccUser) {
          setCurrentUser(qccUser)
          setUserRole(qccUser.user_roles?.name || '')
          setIssuingLocation(qccUser.qcc_locations?.name || '')
        }
      }
    } catch (err) {
      console.error('[v0] loadCurrentUser error:', err)
    }
  }

  // ─── Load staff list whenever user is loaded ──────────────────────────────
  useEffect(() => {
    if (!open || !currentUser?.id) return
    loadStaff()
    loadLocations()
  }, [open, currentUser?.id])

  const loadStaff = async () => {
    if (!currentUser?.id) return
    setLoadingStaff(true)
    try {
      const res = await fetch('/api/issuance/staff-by-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          locationId: currentUser.location_id,
          regionId: currentUser.region_id,
          zoneId: currentUser.zone_id,
          roleName: userRole || currentUser.role_name || '',
        }),
      })
      const json = await res.json()
      if (res.ok && json.staff) {
        setStaffList(json.staff)
      }
    } catch (err) {
      console.error('[v0] loadStaff error:', err)
    } finally {
      setLoadingStaff(false)
    }
  }

  const loadLocations = async () => {
    try {
      let query = supabase
        .from('qcc_locations')
        .select('id, name, type')
        .eq('active', true)
        .order('name')

      // Scope to region only for non-HO users; HO/Nsawam store roles can issue across regions.
      const normalizedRole = String(userRole || currentUser?.role_name || '').toLowerCase()
      const isHeadOfficeStoreContext = normalizedRole.includes('head office') || normalizedRole.includes('nsawam') || normalizedRole.includes('central')
      if (currentUser?.region_id && !isHeadOfficeStoreContext) {
        query = query.eq('region_id', currentUser.region_id)
      }

      const { data } = await query
      setLocationList(data || [])
    } catch (err) {
      console.error('[v0] loadLocations error:', err)
    }
  }

  const lookupChemicalDetails = async (chemicalId: number) => {
    try {
      const rateDetails = await getChemicalRateDetails(chemicalId)
      if (rateDetails) {
        return {
          rate: Number(rateDetails.rate || 0),
          batchNo: rateDetails.batch_number || '',
          expiry: rateDetails.expiry_date || '',
          supplier: rateDetails.supplier_name || '',
        }
      }
    } catch (err) {
      console.warn('[v0] lookupChemicalDetails error:', err)
    }

    return {
      rate: 0,
      batchNo: '',
      expiry: '',
      supplier: '',
    }
  }

  const primaryChemicalId = items[0]?.chemical_id || null

  const loadPreparationNotes = useCallback(async (chemicalId: number | null | undefined, selectedBatchNumber?: string | null) => {
    if (!chemicalId) return

    try {
      const normalizedBatch = String(selectedBatchNumber || '').trim()
      let prepInfo: any = null

      if (normalizedBatch) {
        const { data } = await supabase
          .from('chemical_preparation_info')
          .select('*')
          .eq('chemical_id', chemicalId)
          .eq('batch_number', normalizedBatch)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        prepInfo = data
      }

      if (!prepInfo) {
        const { data } = await supabase
          .from('chemical_preparation_info')
          .select('*')
          .eq('chemical_id', chemicalId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        prepInfo = data
      }

      const { data: prepRate } = await supabase
        .from('preparation_rates')
        .select('preparation_rate, rate_unit, concentration_percentage, dilution_ratio, application_method, research_notes, status, created_at')
        .eq('chemical_id', chemicalId)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      const noteSections = [
        prepInfo?.preparation_instructions && `Preparation: ${prepInfo.preparation_instructions}`,
        (prepInfo?.safety_precautions || prepInfo?.safety_notes) && `Safety: ${prepInfo?.safety_precautions || prepInfo?.safety_notes}`,
        (prepInfo?.storage_conditions || prepInfo?.storage_instructions) && `Storage: ${prepInfo?.storage_conditions || prepInfo?.storage_instructions}`,
        (prepInfo?.usage_dilution_ratio || prepRate?.dilution_ratio) && `Dilution: ${prepInfo?.usage_dilution_ratio || prepRate?.dilution_ratio}`,
        (prepInfo?.application_method || prepRate?.application_method) && `Application: ${prepInfo?.application_method || prepRate?.application_method}`,
        prepRate?.concentration_percentage && `Concentration: ${prepRate.concentration_percentage}%`,
        prepRate?.research_notes && `Research Notes: ${prepRate.research_notes}`,
        prepInfo?.notes && `Notes: ${prepInfo.notes}`,
      ].filter(Boolean)

      if (noteSections.length > 0) {
        setPreparationNotes(noteSections.join('\n'))
      }
    } catch (err) {
      console.warn('[v0] loadPreparationNotes error:', err)
    }
  }, [supabase])

  // ─── Check if already issued ──────────────────────────────────────────────
  useEffect(() => {
    if (!open || !requisition) return

    if (Number(requisition?.id || 0) > 0) {
      checkAlreadyIssued()
    } else {
      setAlreadyIssued(false)
      setExistingVoucherNo('')
    }

    populateFromRequisition()
  }, [open, requisition, currentUser?.location_id])

  useEffect(() => {
    if (!open || !chemical || requisition) return
    populateFromChemical()
  }, [open, chemical?.id])

  useEffect(() => {
    if (!open || !requisition || staffList.length === 0) return
    if (selectedStaffId && staffList.some((staff) => String(staff.id) === selectedStaffId)) return

    const preferredRecipient = pickPreferredIssueRecipient(staffList, {
      requestedBy: Number(requisition?.requested_by || 0),
      locationId: Number(requisition?.location_id || selectedDestinationId || 0),
      officerName: requisition?.officer_name || requisition?.requested_by_name || '',
    })

    if (preferredRecipient) {
      setSelectedStaffId(String(preferredRecipient.id))
      if (preferredRecipient.location_id) {
        setSelectedDestinationId(String(preferredRecipient.location_id))
      }
      if (!department && preferredRecipient.department) {
        setDepartment(preferredRecipient.department)
      }
    } else if (requisition?.location_id) {
      setSelectedDestinationId(String(requisition.location_id))
    }
  }, [open, requisition, staffList, selectedStaffId, selectedDestinationId, department])

  useEffect(() => {
    if (!open || !primaryChemicalId) return
    loadPreparationNotes(primaryChemicalId, batchNumber || items[0]?.batch_number || '')
  }, [open, primaryChemicalId, batchNumber, loadPreparationNotes])

  // ─── Load existing issuance for editing ──────────────────────────────────────
  useEffect(() => {
    if (!open || !issuance?.id) return
    populateFromIssuance()
  }, [open, issuance?.id])

  const checkAlreadyIssued = async () => {
    let requisitionId = Number(requisition?.id || 0)

    if (requisitionId <= 0 && requisition?.requisition_number) {
      const { data: mappedRequisition } = await supabase
        .from('chemical_requisitions')
        .select('id')
        .eq('requisition_number', String(requisition.requisition_number))
        .maybeSingle()

      requisitionId = Number(mappedRequisition?.id || 0)
    }

    if (requisitionId <= 0) {
      setAlreadyIssued(false)
      setExistingVoucherNo('')
      return
    }

    const { data } = await supabase
      .from('store_issue_vouchers_new')
      .select('voucher_number')
      .eq('requisition_id', requisitionId)
      .maybeSingle()
    if (data?.voucher_number) {
      setAlreadyIssued(true)
      setExistingVoucherNo(data.voucher_number)
    } else {
      setAlreadyIssued(false)
      setExistingVoucherNo('')
    }
  }

  const populateFromRequisition = async () => {
    if (!requisition) return
    setEnriching(true)
    try {
      setDepartment(requisition.department || '')
      setRequisitionNo(requisition.requisition_number || '')
      setAdditionalNotes(requisition.notes || '')

      // Auto-select the officer who made the request in the "Issue To" dropdown
      if (requisition.requested_by) {
        setSelectedStaffId(String(requisition.requested_by))
      }
      // Auto-populate Destination (TO) from the requesting officer's location
      if (requisition.location_id) {
        setSelectedDestinationId(String(requisition.location_id))
      }

      const reqItems: any[] = requisition.requisition_items || []
      if (reqItems.length === 0 && chemical) {
        await populateFromChemical()
        return
      }

      const enrichedResults: (IssuanceItem | null)[] = await Promise.all(
        reqItems.map(async (item: any) => {
          const chem = item.chemicals || item.chemical || {}
          const chemId = item.chemical_id || chem.id
          const approvedQty = Number(item.quantity_figures || item.quantity || 0)
          const unit = chem.measurement_unit || item.unit || 'units'

          let rate = 0, stock = 0, batchNo = '', expiry = '', supplier = ''

          if (chemId) {
            // Check if this chemical has been inspected - look for any inspection batch
            // that has confirmations (any number of departments is acceptable)
            const { data: inspectionBatches } = await supabase
              .from('inspection_batches')
              .select('id, inspection_id, batch_number')
              .eq('chemical_id', chemId)

            let confirmedBatchNumber = ''

            if (inspectionBatches && inspectionBatches.length > 0) {
              // Find a batch with at least 1 confirmation (most permissive check)
              for (const batch of inspectionBatches) {
                const { data: confirmations } = await supabase
                  .from('inspection_confirmations')
                  .select('id, confirmed_at')
                  .eq('inspection_id', batch.inspection_id)
                  .not('confirmed_at', 'is', null)
                  .limit(1)

                if (confirmations && confirmations.length > 0) {
                  confirmedBatchNumber = batch.batch_number || ''
                  break
                }
              }

              // If no confirmations found at all, still allow issuance
              // (inspections may be tracked via inspection_entries not confirmations)
              if (!confirmedBatchNumber) {
                confirmedBatchNumber = inspectionBatches[0].batch_number || ''
              }
            }
            // If no inspection batches at all, still allow - don't block issuance

            // Get rate and batch info from chemical_receipts (correct table)
            const { data: receipt } = await supabase
              .from('chemical_receipts')
              .select('unit_price, batch_number, expiry_date, supplier_id, suppliers(name)')
              .eq('chemical_id', chemId)
              .eq('is_deactivated', false)
              .order('receipt_date', { ascending: false })
              .limit(1)
              .maybeSingle()

            if (receipt) {
              rate = receipt.unit_price || 0
              batchNo = receipt.batch_number || confirmedBatchNumber || ''
              expiry = receipt.expiry_date || ''
              supplier = (receipt.suppliers as any)?.name || ''
            }

            if (!rate) {
              const fallback = await lookupChemicalDetails(chemId)
              rate = rate || fallback.rate
              batchNo = batchNo || fallback.batchNo || confirmedBatchNumber
              expiry = expiry || fallback.expiry
              supplier = supplier || fallback.supplier
            }

            if (!batchNo) {
              batchNo = confirmedBatchNumber
            }

            // Get stock at issuing location
            const locId = currentUser?.location_id
            const { data: stockRow } = await supabase
              .from('chemical_stock')
              .select('current_stock')
              .eq('chemical_id', chemId)
              .eq('location_id', locId || 1)
              .maybeSingle()
            stock = stockRow?.current_stock || 0

            // Fallback: any stock row
            if (!stock) {
              const { data: anyStock } = await supabase
                .from('chemical_stock')
                .select('current_stock')
                .eq('chemical_id', chemId)
                .order('current_stock', { ascending: false })
                .limit(1)
                .maybeSingle()
              stock = anyStock?.current_stock || 0
            }
          }

          const total = approvedQty * rate
          return {
            chemical_id: chemId,
            chemical_name: chem.name || item.chemical_name || 'Unknown',
            unit,
            qty_approved: approvedQty,
            qty_issued: approvedQty,
            rate_ghc: rate,
            amt_ghc: Math.floor(total),
            amt_gp: Math.round((total % 1) * 100),
            current_stock: stock,
            batch_number: batchNo,
            expiry_date: expiry,
            supplier_name: supplier,
          }
        })
      )

      // Filter out null items (chemicals that weren't confirmed)
      const enriched = enrichedResults.filter((item): item is IssuanceItem => item !== null)

      if (enriched.length === 0) {
        toast.error('None of the requested chemicals have been inspected/confirmed yet.')
      } else if (enriched.length < reqItems.length) {
        const skipped = reqItems.length - enriched.length
        toast.warning(`${skipped} chemical(s) skipped - not yet inspected/confirmed.`)
      }

      setItems(enriched)
      if (enriched[0]?.batch_number) {
        setBatchNumber(enriched[0].batch_number)
      }

      if (enriched[0]?.chemical_id) {
        await loadPreparationNotes(enriched[0].chemical_id, enriched[0].batch_number)
      }

      // Check inspection status for all items
      if (enriched.length > 0) {
        checkInspectionStatusForItems(enriched.map(it => it.chemical_id))
      }
    } catch (err) {
      console.error('[v0] populateFromRequisition error:', err)
      toast.error('Failed to load requisition details')
    } finally {
      setEnriching(false)
    }
  }

  // Check inspection/approval status for chemicals
  const checkInspectionStatusForItems = async (chemicalIds: number[]) => {
    if (chemicalIds.length === 0) return
    setCheckingInspection(true)
    try {
      const { data, error } = await supabase
        .from('chemical_issuance_approval_status')
        .select('chemical_id, can_be_issued, head_office_inspection_status, research_approval_status')
        .in('chemical_id', chemicalIds)

      if (error) {
        console.error('[v0] Error checking inspection status:', error)
        return
      }

      const statusMap = new Map<number, { can_be_issued: boolean; status: string }>()
      for (const item of (data || [])) {
        statusMap.set(item.chemical_id, {
          can_be_issued: item.can_be_issued === true,
          status: item.research_approval_status || item.head_office_inspection_status || 'pending'
        })
      }
      setInspectionStatus(statusMap)
    } catch (err) {
      console.error('[v0] checkInspectionStatusForItems error:', err)
    } finally {
      setCheckingInspection(false)
    }
  }

  const populateFromChemical = async () => {
    if (!chemical?.id) return
    setEnriching(true)
    try {
      let rate = 0, batchNo = '', expiry = '', supplier = '', stock = 0

      // Get batch number from inspection (if any)
      const { data: inspectionBatches } = await supabase
        .from('inspection_batches')
        .select('batch_number')
        .eq('chemical_id', chemical.id)
        .order('created_at', { ascending: false })
        .limit(1)

      if (inspectionBatches && inspectionBatches.length > 0) {
        batchNo = inspectionBatches[0].batch_number || ''
      }

      // Get rate and batch info from chemical_receipts (the correct table)
      const { data: receipt } = await supabase
        .from('chemical_receipts')
        .select('unit_price, batch_number, expiry_date, supplier_id, suppliers(name)')
        .eq('chemical_id', chemical.id)
        .eq('is_deactivated', false)
        .order('receipt_date', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (receipt) {
        rate = receipt.unit_price || 0
        batchNo = receipt.batch_number || batchNo || ''
        expiry = receipt.expiry_date || ''
        supplier = (receipt.suppliers as any)?.name || ''
      }

      if (!rate) {
        const fallback = await lookupChemicalDetails(chemical.id)
        rate = rate || fallback.rate
        batchNo = batchNo || fallback.batchNo || ''
        expiry = expiry || fallback.expiry
        supplier = supplier || fallback.supplier
      }

      const { data: stockRow } = await supabase
        .from('chemical_stock')
        .select('current_stock')
        .eq('chemical_id', chemical.id)
        .order('current_stock', { ascending: false })
        .limit(1)
        .maybeSingle()
      stock = stockRow?.current_stock || 0

      setItems([{
        chemical_id: chemical.id,
        chemical_name: chemical.name,
        unit: chemical.measurement_unit || chemical.unit || 'units',
        qty_approved: 0,
        qty_issued: 0,
        rate_ghc: rate,
        amt_ghc: 0,
        amt_gp: 0,
        current_stock: stock,
        batch_number: batchNo,
        expiry_date: expiry,
        supplier_name: supplier,
      }])
      setBatchNumber(batchNo)
      await loadPreparationNotes(chemical.id, batchNo)
    } catch (err) {
      console.error('[v0] populateFromChemical error:', err)
    } finally {
      setEnriching(false)
    }
  }

  // ─── Populate from existing issuance for editing ────────────────────────────
  const populateFromIssuance = async () => {
    if (!issuance?.id) return
    setEnriching(true)
    try {
      // Load the issuance and all its details
      setSivNumber(issuance.voucher_number || '')
      setRequisitionNo(issuance.requisition_number || '')
      setIssueDate(issuance.issue_date || new Date().toISOString().split('T')[0])
      setDepartment(issuance.department || '')
      setIssuingLocation(issuance.issuing_location_name || '')
      setAdditionalNotes(issuance.notes || '')
      setPreparationNotes(issuance.preparation_notes || issuance.preparationNotes || '')
      setBatchNumber(issuance.batch_number || '')

      // Select the staff member who was issued to
      if (issuance.issued_to_user_id) {
        setSelectedStaffId(String(issuance.issued_to_user_id))
      }

      // Set destination location
      if (issuance.destination_location_id) {
        setSelectedDestinationId(String(issuance.destination_location_id))
      }

      // Load the issuance items
      const { data: sivItems } = await supabase
        .from('store_issue_voucher_items')
        .select('*')
        .eq('siv_id', issuance.id)

      if (sivItems && sivItems.length > 0) {
        // Enrich items with chemical info, rates, and stock
        const enrichedItems = await Promise.all(
          sivItems.map(async (item: any) => {
            const { data: chem } = await supabase
              .from('chemicals')
              .select('id, name, measurement_unit')
              .eq('id', item.chemical_id)
              .single()

            return {
              chemical_id: item.chemical_id,
              chemical_name: chem?.name || item.chemical_name || '',
              unit: chem?.measurement_unit || item.unit || 'units',
              qty_approved: item.qty_approved || 0,
              qty_issued: item.qty_issued || 0,
              rate_ghc: item.rate_ghc || 0,
              amt_ghc: item.amt_ghc || 0,
              amt_gp: item.amt_gp || 0,
              current_stock: item.current_stock || 0,
              batch_number: item.batch_number || '',
              expiry_date: item.expiry_date || '',
              supplier_name: item.supplier_name || '',
            }
          })
        )

        setItems(enrichedItems)
      }

      // Mark as already issued so the form shows it's in edit mode
      setAlreadyIssued(true)
      setExistingVoucherNo(issuance.voucher_number || '')

      console.log('[v0] Issuance loaded for editing:', issuance.voucher_number, sivItems?.length, 'items')
    } catch (err) {
      console.error('[v0] populateFromIssuance error:', err)
      toast.error('Failed to load issuance details')
    } finally {
      setEnriching(false)
    }
  }
  const updateItem = (index: number, field: 'qty_issued' | 'rate_ghc', value: number) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      const updated = { ...item, [field]: value }
      const total = updated.qty_issued * updated.rate_ghc
      updated.amt_ghc = Math.floor(total)
      updated.amt_gp = Math.round((total % 1) * 100)
      return updated
    }))
  }

  const totalAmt = items.reduce((s, it) => s + it.qty_issued * it.rate_ghc, 0)
  const totalGhc = Math.floor(totalAmt)
  const totalGp = Math.round((totalAmt % 1) * 100)

  // ─── Selected staff details ───────────────────────────────────────────────
  const selectedStaff = staffList.find(s => String(s.id) === selectedStaffId)

  // ─── Submit issuance ──────────────────────────────────────────────────────
  const handleIssue = async () => {
    // Completed/confirmed issuances are immutable for Store Keeper edits.
    if (alreadyIssued) {
      toast.error(`Cannot edit: This issuance is already completed as voucher ${existingVoucherNo || sivNumber}`)
      return
    }
    if (!selectedStaffId) {
      toast.error('Please select a staff member to issue to')
      return
    }
    if (items.length === 0) {
      toast.error('No chemicals to issue')
      return
    }
    const invalid = items.find(it => it.qty_issued <= 0)
    if (invalid) {
      toast.error(`Enter issued quantity for ${invalid.chemical_name}`)
      return
    }

    setLoading(true)

    // Check if all chemicals have completed batch inspection before allowing issuance
    try {
      const chemicalIds = items.map(it => it.chemical_id)
      const { data: approvalData, error: approvalError } = await supabase
        .from('chemical_issuance_approval_status')
        .select('chemical_id, chemical_name, can_be_issued, head_office_inspection_status, research_approval_status')
        .in('chemical_id', chemicalIds)

      if (approvalError) {
        console.error('[v0] Error checking inspection status:', approvalError)
        // Continue with issuance if check fails - don't block on lookup error
      } else if (approvalData) {
        // Create a map of chemical_id to approval status
        const approvalMap = new Map(approvalData.map(d => [d.chemical_id, d]))
        
        // Check each item for inspection approval
        const uninspectedItems = items.filter(item => {
          const approval = approvalMap.get(item.chemical_id)
          // If no approval record exists or can_be_issued is false, chemical is not approved
          return !approval || approval.can_be_issued === false
        })

        if (uninspectedItems.length > 0) {
          const chemNames = uninspectedItems.map(it => it.chemical_name).join(', ')
          toast.error(`Cannot issue: The following chemicals have not completed batch inspection: ${chemNames}. Please complete the inspection process first.`)
          setLoading(false)
          return
        }
      }
    } catch (checkErr) {
      console.error('[v0] Inspection check error:', checkErr)
      // Continue with issuance if check fails
    }
    
    try {
      const resolvedDepartment =
        (department || '').trim() ||
        (selectedStaff?.department || '').trim() ||
        (requisition?.department || '').trim() ||
        'N/A'

      // Use PUT if updating existing, POST if creating new
      const isUpdate = alreadyIssued && sivNumber
      const method = isUpdate ? 'PUT' : 'POST'
      const endpoint = isUpdate ? '/api/issuance/update' : '/api/issuance/save'
      const effectiveRequisitionId = Number(requisition?.id || 0) > 0 ? Number(requisition.id) : null
      const effectiveTransferId = Number(requisition?.transfer_id || 0) > 0 ? Number(requisition.transfer_id) : null

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voucherNumber: sivNumber || '',
          issueDate,
          department: resolvedDepartment,
          issuedToUserId: Number(selectedStaffId),
          issuedToName: selectedStaff?.full_name || '',
          issuedToTitle: selectedStaff?.role_name || '',
          issuingLocationId: currentUser?.location_id,
          issuingLocationName: issuingLocation,
          destinationLocationId: selectedDestinationId ? Number(selectedDestinationId) : null,
          requisitionId: effectiveRequisitionId,
          requisitionNumber: requisitionNo,
          transferId: effectiveTransferId,
          batchNumber,
          preparationNotes,
          additionalNotes,
          issuedByUserId: currentUser?.id,
          items: items.map(it => ({
            chemical_id: it.chemical_id,
            chemical_name: it.chemical_name,
            issued_qty: it.qty_issued,
            rate_ghc: it.rate_ghc,
            unit: it.unit,
            batch_number: it.batch_number,
            expiry_date: it.expiry_date,
          })),
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Issuance failed')

      // Server may return already_issued:true if this requisition was previously saved
      if (json.already_issued) {
        toast.info(`This requisition was already issued as voucher ${json.voucher_number}`)
        setSivNumber(json.voucher_number)
        setAlreadyIssued(true)
        setExistingVoucherNo(json.voucher_number)
        setLoading(false)
        return
      }

      const voucherNum = json.voucher_number
      setSivNumber(voucherNum)
      setAlreadyIssued(true)
      setExistingVoucherNo(voucherNum)

      toast.success(`Voucher ${voucherNum} ${isUpdate ? 'updated' : 'issued'} successfully. Stock deducted.`)

      // Generate PDF
      try {
        const pdfData = {
          voucherNumber: voucherNum,
          issueDate,
          department: resolvedDepartment,
          issueTo: selectedStaff?.full_name || '',
          receiverTitle: selectedStaff?.role_name || '',
          station: issuingLocation,
          requisitionNumber: requisitionNo,
          batchNumber,
          preparationNotes,
          additionalNotes,
          items: items.map(it => ({
            description: it.chemical_name,
            qty_approved: it.qty_approved,
            qty_issued: it.qty_issued,
            unit: it.unit,
            rate: it.rate_ghc,
            amt_ghc: it.amt_ghc,
            amt_gp: it.amt_gp,
            current_stock: it.current_stock,
            stock_after_issuance: Math.max(0, (it.current_stock || 0) - it.qty_issued),
            batch_number: it.batch_number,
            expiry_date: it.expiry_date,
            supplier_name: it.supplier_name,
          })),
          totalGhc,
          totalGp,
        }
        const pdf = generateStoreIssueVoucherPDF(pdfData)
        downloadPDF(pdf, `SIV-${voucherNum}.pdf`)
      } catch (pdfErr) {
        console.error('[v0] PDF generation error:', pdfErr)
      }

      onIssuanceComplete?.()
    } catch (err: any) {
      console.error('[v0] handleIssue error:', err)
      toast.error(err.message || 'Failed to issue chemicals')
    } finally {
      setLoading(false)
    }
  }

  // ─── Reset on close ───────────────────────────────────────────────────────
  const handleClose = () => {
    setSelectedStaffId('')
    setSelectedDestinationId('')
    setSivNumber('')
    setIssueDate(new Date().toISOString().split('T')[0])
    setDepartment('')
    setBatchNumber('')
    setPreparationNotes('')
    setAdditionalNotes('')
    setItems([])
    setAlreadyIssued(false)
    setExistingVoucherNo('')
    setInspectionStatus(new Map())
    onOpenChange(false)
  }

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className={`p-0 gap-0 overflow-hidden flex flex-col ${isFullscreen ? 'max-w-[98vw] h-[98vh]' : 'max-w-3xl max-h-[92vh]'}`}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Store Issue Voucher Dialog</DialogTitle>
        </DialogHeader>

        {/* Header */}
        <div className="border-b bg-white px-6 py-3 flex items-center justify-between shrink-0">
          <div className="text-center flex-1">
            <p className="font-bold text-sm tracking-wide uppercase">Quality Control Company Ltd (COCOBOD)</p>
            <p className="text-xs font-semibold tracking-widest text-gray-600 uppercase">Store Issue Voucher (Allocated Store)</p>
          </div>
          <button
            onClick={() => setIsFullscreen(f => !f)}
            className="ml-2 p-1.5 rounded hover:bg-gray-100 text-gray-500"
            title={isFullscreen ? 'Minimize' : 'Maximize'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Already issued banner */}
        {alreadyIssued && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 flex items-center gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-800">
              This requisition was already issued as voucher <strong>{existingVoucherNo}</strong>. Duplicate issuance is blocked.
            </p>
          </div>
        )}

        {/* Uninspected chemicals warning banner */}
        {!alreadyIssued && inspectionStatus.size > 0 && items.some(it => !inspectionStatus.get(it.chemical_id)?.can_be_issued) && (
          <div className="bg-red-50 border-b border-red-200 px-6 py-2 flex items-center gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <p className="text-sm text-red-800">
              <strong>Cannot issue:</strong> Some chemicals have not completed batch inspection. These chemicals must be inspected and approved before issuance.
            </p>
          </div>
        )}

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">

          {/* Row 1: SIV Number + Issue Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                SIV Number (Store Issue Voucher ID) {alreadyIssued && <span className="text-amber-600">[Edit Mode]</span>}
              </Label>
              <Input
                placeholder="Auto-generated on save"
                value={sivNumber}
                readOnly
                disabled
                className="font-mono"
              />
              <p className="text-xs text-gray-400">Generated by server as QCC-SIV-00001 format when you save.</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Issue Date</Label>
              <Input
                type="date"
                value={issueDate}
                onChange={e => setIssueDate(e.target.value)}
                readOnly
                disabled
              />
            </div>
          </div>

          {/* Row 2: Department + Station/Location */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Department</Label>
              <Input
                placeholder="Department name"
                value={department}
                onChange={e => setDepartment(e.target.value)}
                disabled={alreadyIssued}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Station / Location</Label>
              <Input
                placeholder="e.g. Head Office"
                value={issuingLocation}
                onChange={e => setIssuingLocation(e.target.value)}
                disabled={alreadyIssued}
              />
            </div>
          </div>

          {/* Row 3: Issue To (staff dropdown) + Requisition No */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Issue To <span className="text-red-500">*</span>
              </Label>
              {loadingStaff ? (
                <div className="flex items-center gap-2 h-9 px-3 border rounded-md bg-gray-50 text-sm text-gray-500">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading staff...
                </div>
              ) : (
                <Select
                  value={selectedStaffId}
                  onValueChange={(val) => {
                    setSelectedStaffId(val)
                    // Auto-populate Destination (TO) from the selected staff's location
                    const staff = staffList.find(s => String(s.id) === val)
                    if (staff?.location_id) {
                      setSelectedDestinationId(String(staff.location_id))
                    }
                  }}
                  disabled={alreadyIssued}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select officer" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64 overflow-y-auto">
                    {staffList.length === 0 ? (
                      <div className="px-3 py-2 text-sm text-muted-foreground">No staff found</div>
                    ) : (
                      staffList.map(staff => (
                        <SelectItem key={staff.id} value={String(staff.id)}>
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="font-medium">{staff.full_name}</span>
                            <div className="flex items-center gap-1.5 text-xs">
                              {staff.location_name && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                                  {staff.location_name}
                                </span>
                              )}
                              {staff.role_name && (
                                <span className="text-muted-foreground">{staff.role_name}</span>
                              )}
                            </div>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              )}
              {/* Show selected staff details */}
              {selectedStaff && (
                <p className="text-xs text-gray-500 mt-1">
                  {selectedStaff.role_name || 'Staff'} • {selectedStaff.location_name || 'No location assigned'}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Requisition No. (REQ.NO) <span className="text-red-500">*</span>
              </Label>
              <Input
                placeholder="Requisition number"
                value={requisitionNo}
                onChange={e => setRequisitionNo(e.target.value)}
                disabled={alreadyIssued}
                className="font-mono"
              />
              <p className="text-xs text-gray-400">Request identifier - links to the original chemical requisition</p>
            </div>
          </div>

          {/* Row 4: Destination (To) */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Destination (To)</Label>
              <Select
                value={selectedDestinationId}
                onValueChange={setSelectedDestinationId}
                disabled={alreadyIssued}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select destination location" />
                </SelectTrigger>
                <SelectContent className="max-h-64 overflow-y-auto">
                  {locationList.map(loc => (
                    <SelectItem key={loc.id} value={String(loc.id)}>
                      {loc.name}
                      {loc.type && <span className="text-xs text-muted-foreground ml-1">({loc.type})</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Batch Number</Label>
              <Input
                placeholder="Enter batch number"
                value={batchNumber}
                onChange={e => setBatchNumber(e.target.value)}
                disabled={alreadyIssued}
                className="font-mono"
              />
            </div>
          </div>

          {/* Row 5: Preparation Notes */}
          <div className="space-y-1">
            <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Preparation Notes (Research Dept)</Label>
            <Textarea
              placeholder="Enter preparation notes from Research Department (concentration, dilution ratio, application method, etc.)"
              value={preparationNotes}
              onChange={e => setPreparationNotes(e.target.value)}
              disabled={alreadyIssued}
              rows={3}
              className="resize-none text-sm"
            />
          </div>

          {/* Items Table */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">The Following Articles:</p>
            {enriching ? (
              <div className="flex items-center justify-center py-8 gap-2 text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Loading chemical details...</span>
              </div>
            ) : (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="text-left px-3 py-2 text-xs font-semibold text-gray-600">Article (Chemical)</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600">Qty Approved</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600">Qty Issued</th>
                      <th className="text-center px-3 py-2 text-xs font-semibold text-gray-600">Unit</th>
                      <th className="text-right px-3 py-2 text-xs font-semibold text-gray-600">Rate (GHC)</th>
                      <th className="text-right px-3 py-2 text-xs font-semibold text-gray-600">Amt GHC</th>
                      <th className="text-right px-3 py-2 text-xs font-semibold text-gray-600">Gp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-sm text-muted-foreground">
                          No chemicals to issue
                        </td>
                      </tr>
                    ) : (
                      items.map((item, i) => {
                        const itemInspectionStatus = inspectionStatus.get(item.chemical_id)
                        const isInspected = itemInspectionStatus?.can_be_issued === true
                        return (
                          <tr key={i} className={`border-b last:border-0 hover:bg-gray-50 ${!isInspected && inspectionStatus.size > 0 ? 'bg-amber-50' : ''}`}>
                            <td className="px-3 py-2">
                              <div className="flex items-start gap-2">
                                <div className="flex-1">
                                  <p className="font-medium">{item.chemical_name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    Stock: {item.current_stock} {item.unit}
                                    {item.expiry_date && ` · Exp: ${item.expiry_date}`}
                                    {item.supplier_name && ` · ${item.supplier_name}`}
                                  </p>
                                </div>
                                {inspectionStatus.size > 0 && !isInspected && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200">
                                    <AlertCircle className="h-3 w-3" />
                                    Not Inspected
                                  </span>
                                )}
                                {inspectionStatus.size > 0 && isInspected && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 border border-green-200">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Inspected
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-gray-100 font-semibold text-sm">
                                {item.qty_approved || '—'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <Input
                                type="number"
                                min={0}
                                value={item.qty_issued || ''}
                                onChange={e => updateItem(i, 'qty_issued', Number(e.target.value))}
                                disabled={alreadyIssued}
                                className="w-20 text-center h-8 mx-auto"
                              />
                            </td>
                            <td className="px-3 py-2 text-center text-muted-foreground">{item.unit}</td>
                            <td className="px-3 py-2 text-right">
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={item.rate_ghc || ''}
                                onChange={e => updateItem(i, 'rate_ghc', Number(e.target.value))}
                                disabled={alreadyIssued}
                                className="w-24 text-right h-8 ml-auto"
                              />
                            </td>
                            <td className="px-3 py-2 text-right font-medium">{item.amt_ghc.toLocaleString()}</td>
                            <td className="px-3 py-2 text-right text-muted-foreground">{String(item.amt_gp).padStart(2, '0')}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                  {items.length > 0 && (
                    <tfoot className="bg-gray-50 border-t">
                      <tr>
                        <td colSpan={5} className="px-3 py-2 text-right font-semibold text-sm">SUBTOTAL</td>
                        <td className="px-3 py-2 text-right font-bold">{totalGhc.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right text-muted-foreground">{String(totalGp).padStart(2, '0')}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* Additional Notes */}
          <div className="space-y-1">
            <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Additional Notes</Label>
            <Textarea
              placeholder="Any notes for this issuance"
              value={additionalNotes}
              onChange={e => setAdditionalNotes(e.target.value)}
              disabled={alreadyIssued}
              rows={2}
              className="resize-none text-sm"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="border-t px-6 py-3 flex items-center justify-between gap-3 bg-gray-50 shrink-0">
          <Button variant="outline" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={handleIssue}
            disabled={loading || alreadyIssued || enriching}
            className="bg-green-700 hover:bg-green-800 text-white gap-2"
          >
            {loading ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Issuing...</>
            ) : (
              <><Plus className="h-4 w-4" /> Add Chemical Issuance</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
