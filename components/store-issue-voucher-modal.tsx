'use client'

import React, { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Download, AlertCircle, Loader2, Maximize2, Plus } from 'lucide-react'
import { generateStoreIssueVoucherPDF, downloadPDF } from '@/lib/pdf-generator'
import { recordIssuanceInTally } from '@/lib/tally-card-helper'

interface ChemicalData {
  id: number
  name: string
  unit?: string
  measurement_unit?: string
  unit_price?: number
  rate?: number
  supplier_name?: string
  supplier_id?: number
  expiry_date?: string
  batch_number?: string
  current_stock?: number
  safety_notes?: string
}

interface IssuanceItem {
  chemical_id: number
  chemical_name: string
  unit: string
  quantity: number       // approved quantity from requisition
  issued_qty: number     // editable by storekeeper
  rate_ghc: number       // editable
  amt_ghc: number        // computed
  amt_gp: number         // computed pesewas
  current_stock: number
  batch_number: string
  expiry_date: string
  supplier_name: string
  safety_notes: string
}

interface StoreIssueVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  chemical?: ChemicalData | null
  requisition?: any
  onIssuanceComplete?: () => void
}

export function StoreIssueVoucherModal({
  open,
  onOpenChange,
  chemical,
  requisition,
  onIssuanceComplete
}: StoreIssueVoucherModalProps) {
  const supabase = createClient()
  
  // User role state for permission checking
  const [currentQccUser, setCurrentQccUser] = useState<any>(null)
  const [userRole, setUserRole] = useState<string>('')
  
  // Staff list for "Issue To" dropdown
  const [locationStaff, setLocationStaff] = useState<any[]>([])
  const [loadingStaff, setLoadingStaff] = useState(false)

  // Roles that can issue chemicals at non-HO locations
  const ISSUER_ROLES = [
    'Head Office Central Stores Keeper',
    'Regional Store Keeper',
    'District Store Keeper',
    'District Officer',
    'Zonal Head',
    'Zonal Officer',
    'Regional Manager',
  ]
  
  // Check if user can issue chemicals (storekeeper or authorized officer)
  const isStorekeeper = ISSUER_ROLES.includes(userRole)
  
  // Check if the user is at a non-HO location (regional, district, or zonal)
  const isNonHOUser = ['Regional Store Keeper', 'District Store Keeper', 'District Officer', 'Zonal Head', 'Zonal Officer', 'Regional Manager'].includes(userRole)
  
  // Track issuance status
  const [issuanceStatus, setIssuanceStatus] = useState<'pending' | 'issued' | 'loading'>('loading')
  const [existingIssuanceRecord, setExistingIssuanceRecord] = useState<any>(null)
  const [issuedVoucherNumber, setIssuedVoucherNumber] = useState<string>('')
  
  // Quantity change reason state
  const [showQuantityChangeDialog, setShowQuantityChangeDialog] = useState(false)
  const [quantityChangeReason, setQuantityChangeReason] = useState('')
  const [quantityChanges, setQuantityChanges] = useState<Array<{chemical_name: string, approved: number, issued: number}>>([])
  const [pendingSubmit, setPendingSubmit] = useState(false)
  const [loading, setLoading] = useState(false)
  const [enriching, setEnriching] = useState(false)
  const [items, setItems] = useState<IssuanceItem[]>([])

  // Header fields — all editable
  const [sivNumber, setSivNumber] = useState('')
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0])
  const [department, setDepartment] = useState('')
  const [issueTo, setIssueTo] = useState('')
  const [issuingLocation, setIssuingLocation] = useState('Head Office - Nsawam Store')
  const [requisitionNo, setRequisitionNo] = useState('')
  const [batchNumber, setBatchNumber] = useState('')
  const [additionalNotes, setAdditionalNotes] = useState('')
  const [preparationNotes, setPreparationNotes] = useState('')
  const [showPreparationModal, setShowPreparationModal] = useState(false)

  // Fetch current user's role and location on mount
  useEffect(() => {
    const fetchUserRole = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user?.email) {
          const { data: qccUser } = await supabase
            .from('qcc_users')
            .select('*, user_roles(name), qcc_locations(id, name, type, region_id, zone_id)')
            .eq('email', user.email)
            .single()
          
          if (qccUser) {
            setCurrentQccUser(qccUser)
            const roleName = qccUser.user_roles?.name || ''
            setUserRole(roleName)
          }
        }
      } catch (err) {
        console.error('[v0] Error fetching user role:', err)
      }
    }
    if (open) {
      fetchUserRole()
    }
  }, [open])

  // When user's location is known, auto-populate issuing location and load staff
  useEffect(() => {
    if (!currentQccUser?.location_id || !open) return

    const userLocation = currentQccUser.qcc_locations
    if (userLocation?.name) {
      setIssuingLocation(userLocation.name)
    }

    // Load staff at this location (and child locations for regional users)
    loadLocationStaff(currentQccUser.location_id, userRole)
  }, [currentQccUser?.location_id, open, userRole])

  const loadLocationStaff = async (locationId: number, role: string) => {
    setLoadingStaff(true)
    try {
      const isRegionalSK = role === 'Regional Store Keeper' || role === 'Regional Manager'
      const isZonalUser = role === 'Zonal Head' || role === 'Zonal Officer'

      // For Regional SK: fetch all staff from locations sharing the same region_id
      if (isRegionalSK) {
        const regionId = currentQccUser?.qcc_locations?.region_id || currentQccUser?.region_id
        console.log('[v0] Regional SK staff load - regionId:', regionId, 'locationId:', locationId)

        if (regionId) {
          const { data: regionLocs, error: locErr } = await supabase
            .from('qcc_locations')
            .select('id')
            .eq('region_id', regionId)

          console.log('[v0] Region locations:', regionLocs, 'error:', locErr)

          const regionLocIds = (regionLocs || []).map((l: any) => l.id)

          if (regionLocIds.length > 0) {
            const { data: staff, error: staffErr } = await supabase
              .from('qcc_users')
              .select('id, full_name, location_id, department, qcc_locations(id, name, region_id, zone_id), user_roles(name)')
              .in('location_id', regionLocIds)
              .eq('is_deactivated', false)
              .order('full_name')

            console.log('[v0] Regional staff loaded:', staff?.length, 'error:', staffErr)
            setLocationStaff(staff || [])
            return
          }
        }
        // Fallback: load just own location
        const { data: staff } = await supabase
          .from('qcc_users')
          .select('id, full_name, location_id, department, qcc_locations(id, name, region_id, zone_id), user_roles(name)')
          .eq('location_id', locationId)
          .eq('is_deactivated', false)
          .order('full_name')
        setLocationStaff(staff || [])

      } else if (isZonalUser) {
        // Zonal: get all staff from locations in the same zone
        const zoneId = currentQccUser?.qcc_locations?.zone_id || currentQccUser?.zone_id
        console.log('[v0] Zonal user staff load - zoneId:', zoneId)

        if (zoneId) {
          const { data: zoneLocs } = await supabase
            .from('qcc_locations')
            .select('id')
            .eq('zone_id', zoneId)
          const zoneLocIds = (zoneLocs || []).map((l: any) => l.id)

          if (zoneLocIds.length > 0) {
            const { data: staff } = await supabase
              .from('qcc_users')
              .select('id, full_name, location_id, department, qcc_locations(id, name, region_id, zone_id), user_roles(name)')
              .in('location_id', zoneLocIds)
              .eq('is_deactivated', false)
              .order('full_name')
            setLocationStaff(staff || [])
            return
          }
        }
        // Fallback
        const { data: staff } = await supabase
          .from('qcc_users')
          .select('id, full_name, location_id, department, qcc_locations(id, name, region_id, zone_id), user_roles(name)')
          .eq('location_id', locationId)
          .eq('is_deactivated', false)
          .order('full_name')
        setLocationStaff(staff || [])

      } else {
        // District Officer / District SK: same location only
        console.log('[v0] District user staff load - locationId:', locationId)
        const { data: staff, error: staffErr } = await supabase
          .from('qcc_users')
          .select('id, full_name, location_id, department, qcc_locations(id, name, region_id, zone_id), user_roles(name)')
          .eq('location_id', locationId)
          .eq('is_deactivated', false)
          .order('full_name')
        console.log('[v0] District staff loaded:', staff?.length, 'error:', staffErr)
        setLocationStaff(staff || [])
      }
    } catch (err) {
      console.error('[v0] Error loading location staff:', err)
    } finally {
      setLoadingStaff(false)
    }
  }
  
  // Build items and populate header whenever the requisition/chemical changes
  useEffect(() => {
    if (open && requisition) {
      checkIssuanceStatus()
      populateFromRequisition()
    } else if (open && chemical) {
      populateFromChemical()
    }
  }, [open, requisition, chemical])

  const checkIssuanceStatus = async () => {
    if (!requisition?.id) return
    
    setIssuanceStatus('loading')
    try {
      const { data: issuanceRecord } = await supabase
        .from('issuance_records')
        .select('*, issue_voucher_number, status')
        .eq('requisition_id', requisition.id)
        .maybeSingle()
      
      if (issuanceRecord) {
        console.log('[v0] Existing issuance found:', issuanceRecord)
        setExistingIssuanceRecord(issuanceRecord)
        setIssuedVoucherNumber(issuanceRecord.issue_voucher_number || '')
        setIssuanceStatus('issued')
      } else {
        console.log('[v0] No issuance record found - requisition pending')
        setIssuanceStatus('pending')
        setExistingIssuanceRecord(null)
      }
    } catch (err) {
      console.error('[v0] Error checking issuance status:', err)
      setIssuanceStatus('pending')
    }
  }

  const populateFromRequisition = async () => {
    setEnriching(true)
    try {
      // Populate header from requisition
      const officer = requisition.officer_name || requisition.users?.full_name || requisition.officer || ''
      const dept = requisition.department || requisition.department_name || ''
      
      // Issuing location: use the current user's own location, fallback to Head Office
      const userLocationName = currentQccUser?.qcc_locations?.name || 'Head Office - Nsawam Store'

      setDepartment(dept)
      setIssueTo(officer)
      setIssuingLocation(userLocationName)
      setRequisitionNo(requisition.requisition_number || '')

      const reqItems = requisition.requisition_items || []

      if (reqItems.length === 0 && chemical) {
        await populateFromChemical()
        return
      }

      // For each requisition item, enrich with DB data
      const enriched: IssuanceItem[] = await Promise.all(
        reqItems.map(async (item: any) => {
          const chem = item.chemical || item.chemicals || {}
          const chemId = item.chemical_id || chem.id
          const approvedQty = item.quantity_figures || item.quantity || 0
          const unit = chem.measurement_unit || item.unit || 'units'
          let rate = 0
          let stock = item.stock_on_hand || 0
          let batchNo = ''
          let expiry = ''
          let supplier = ''
          let safetyNotes = chem.safety_notes || ''

          // Fetch latest receipt for rate/batch/expiry/supplier
          if (chemId) {
            const { data: rcpt } = await supabase
              .from('chemical_receipts')
              .select('unit_price, batch_number, expiry_date, suppliers(name)')
              .eq('chemical_id', chemId)
              .order('receipt_date', { ascending: false })
              .limit(1)
              .maybeSingle()

            if (rcpt) {
              rate = rcpt.unit_price || 0
              batchNo = rcpt.batch_number || ''
              expiry = rcpt.expiry_date || ''
              supplier = (rcpt.suppliers as any)?.name || ''
            }

            // Also fetch stock
            const { data: stockRow } = await supabase
              .from('chemical_stock')
              .select('current_stock')
              .eq('chemical_id', chemId)
              .maybeSingle()

            if (stockRow) stock = stockRow.current_stock || 0
          }

          const total = approvedQty * rate
          return {
            chemical_id: chemId,
            chemical_name: chem.name || item.chemical_name || 'Unknown',
            unit,
            quantity: approvedQty,
            issued_qty: approvedQty, // default to approved qty, user can change
            rate_ghc: rate,
            amt_ghc: Math.floor(total),
            amt_gp: Math.round((total - Math.floor(total)) * 100),
            current_stock: stock,
            batch_number: batchNo,
            expiry_date: expiry,
            supplier_name: supplier,
            safety_notes: safetyNotes,
          }
        })
      )

      setItems(enriched)
      if (enriched.length > 0) {
        setBatchNumber(enriched[0].batch_number)
      }
    } catch (err) {
      console.error('Error populating requisition:', err)
      toast.error('Failed to load chemical details')
    } finally {
      setEnriching(false)
    }
  }

  const populateFromChemical = async () => {
    if (!chemical?.id) return
    setEnriching(true)
    try {
      let rate = chemical.unit_price || chemical.rate || 0
      let batchNo = chemical.batch_number || ''
      let expiry = chemical.expiry_date || ''
      let supplier = chemical.supplier_name || ''
      let stock = chemical.current_stock || 0

      const { data: rcpt } = await supabase
        .from('chemical_receipts')
        .select('unit_price, batch_number, expiry_date, suppliers(name)')
        .eq('chemical_id', chemical.id)
        .order('receipt_date', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (rcpt) {
        rate = rcpt.unit_price || rate
        batchNo = rcpt.batch_number || batchNo
        expiry = rcpt.expiry_date || expiry
        supplier = (rcpt.suppliers as any)?.name || supplier
      }

      const { data: stockRow } = await supabase
        .from('chemical_stock')
        .select('current_stock')
        .eq('chemical_id', chemical.id)
        .maybeSingle()

      if (stockRow) stock = stockRow.current_stock || 0

      const item: IssuanceItem = {
        chemical_id: chemical.id,
        chemical_name: chemical.name,
        unit: chemical.measurement_unit || chemical.unit || 'units',
        quantity: 0,
        issued_qty: 0,
        rate_ghc: rate,
        amt_ghc: 0,
        amt_gp: 0,
        current_stock: stock,
        batch_number: batchNo,
        expiry_date: expiry,
        supplier_name: supplier,
        safety_notes: chemical.safety_notes || '',
      }

      setItems([item])
      setBatchNumber(batchNo)
      // Issuing location: use the current user's own location
      const userLocationName = currentQccUser?.qcc_locations?.name || 'Head Office - Nsawam Store'
      setIssuingLocation(userLocationName)
    } catch (err) {
      console.error('Error populating chemical:', err)
    } finally {
      setEnriching(false)
    }
  }

  // Recalculate amounts when qty or rate changes
  const updateItem = (index: number, field: 'issued_qty' | 'rate_ghc', value: number) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      const updated = { ...item, [field]: value }
      const total = updated.issued_qty * updated.rate_ghc
      updated.amt_ghc = Math.floor(total)
      updated.amt_gp = Math.round((total - Math.floor(total)) * 100)
      if (updated.amt_gp >= 100) {
        updated.amt_ghc += Math.floor(updated.amt_gp / 100)
        updated.amt_gp = updated.amt_gp % 100
      }
      return updated
    }))
  }

  // Subtotal
  const totalAmt = items.reduce((sum, it) => sum + it.issued_qty * it.rate_ghc, 0)
  const totalGhc = Math.floor(totalAmt)
  const totalGp = Math.round((totalAmt - totalGhc) * 100)

  // Check if any quantities differ from approved amounts
  const checkQuantityChanges = () => {
    const changes = items
      .filter(it => it.issued_qty !== it.quantity && it.quantity > 0)
      .map(it => ({
        chemical_name: it.chemical_name,
        approved: it.quantity,
        issued: it.issued_qty
      }))
    return changes
  }

  const handleGenerateVoucher = async () => {
    // Guard: block if this requisition was already issued
    if (issuanceStatus === 'issued') {
      toast.error(`This requisition was already issued as voucher ${issuedVoucherNumber}. Duplicate issuance is not allowed.`)
      return
    }

    if (items.length === 0) {
      toast.error('No chemicals to issue')
      return
    }
    const invalid = items.find(it => it.issued_qty <= 0)
    if (invalid) {
      toast.error(`Please enter quantity for ${invalid.chemical_name}`)
      return
    }

    // Check if issued quantity differs from approved quantity
    const changes = checkQuantityChanges()
    if (changes.length > 0 && !pendingSubmit) {
      // Show the quantity change reason dialog
      setQuantityChanges(changes)
      setShowQuantityChangeDialog(true)
      return
    }

    await processIssuance()
  }

  // Process the actual issuance after validation/reason provided
  const processIssuance = async () => {
    try {
      setLoading(true)
      const { data: { user: currentUser } } = await supabase.auth.getUser()

      // Get current user's QCC user ID
      const { data: currentQccUser } = await supabase
        .from('qcc_users')
        .select('id, full_name')
        .eq('email', currentUser?.email)
        .maybeSingle()

      // Generate voucher number if not provided
      const voucherNumber = sivNumber || `SIV-${Date.now()}`
      
      // Calculate totals
      const totalGhcAmount = items.reduce((sum, it) => sum + it.amt_ghc, 0)
      const totalGpAmount = items.reduce((sum, it) => sum + it.amt_gp, 0)
      
      // Use the issuing user's location (not hardcoded HO)
      const issuingLocationId = currentQccUser?.location_id || 1

      // 1. Create Store Issue Voucher record in database
      console.log('[v0] Creating store_issue_vouchers_new record...')
      const { data: voucherRecord, error: voucherError } = await supabase
        .from('store_issue_vouchers_new')
        .insert({
          voucher_number: voucherNumber,
          requisition_id: requisition?.id || null,
          department: department,
          issue_to: issueTo,
          station: issuingLocation,
          issued_by: currentQccUser?.id || null,
          issued_at: new Date().toISOString(),
          location_id: issuingLocationId,
          total_amount_ghc: totalGhcAmount,
          total_amount_gp: totalGpAmount,
          stock_deducted: false,
        })
        .select()
        .single()
      
      if (voucherError) {
        console.error('[v0] Error creating voucher record:', voucherError)
        toast.error('Failed to save voucher to database: ' + voucherError.message)
      } else {
        console.log('[v0] Voucher record created:', voucherRecord)
      }
      
      // 2. Update requisition status to 'issued'
      if (requisition?.id) {
        console.log('[v0] Updating requisition status to issued for ID:', requisition.id)
        const { error: updateError } = await supabase
          .from('chemical_requisitions')
          .update({ status: 'issued' })
          .eq('id', requisition.id)
        
        if (updateError) {
          console.error('[v0] Error updating requisition status:', updateError)
        } else {
          console.log('[v0] Requisition status updated to issued')
        }
      }
      
      // 3. Create issuance records for all items in chemical_issuances table
      console.log('[v0] Creating issuance records for', items.length, 'items')
      let createdIssuanceId: number | null = null
      for (const item of items) {
        const { data: issuanceData, error: issuanceError } = await supabase.from('chemical_issuances').insert([{
          chemical_id: item.chemical_id,
          issued_to: currentQccUser?.id,
          issued_by: currentQccUser?.id,
          from_location_id: issuingLocationId,
          number_of_units: item.issued_qty,
          unit_type: item.unit,
          unit_price: item.rate_ghc,
          total_cost: item.issued_qty * item.rate_ghc,
          purpose: additionalNotes,
          issuance_date: issueDate,
          notes: additionalNotes + (preparationNotes ? `\n\nPreparation Notes: ${preparationNotes}` : ''),
          confirmed: false,
          authorization_status: 'approved',
          requisition_number: requisitionNo || requisition?.requisition_number,
        }]).select().maybeSingle()

        if (issuanceError) {
          console.error('[v0] Error creating issuance record for', item.chemical_name, ':', issuanceError)
          toast.error(`Failed to create issuance record for ${item.chemical_name}`)
        } else {
          console.log('[v0] Issuance record created for:', item.chemical_name)
          if (issuanceData?.id) {
            createdIssuanceId = issuanceData.id
            
            // Create corresponding issuance confirmation entry so the recipient can see it in their Confirmations tab
            console.log('[v0] Creating issuance confirmation entry for issuance ID:', createdIssuanceId)
            const { error: confirmationError } = await supabase
              .from('issuance_confirmations')
              .insert({
                issuance_id: createdIssuanceId,
                receiver_id: currentQccUser?.id, // Recipient who needs to confirm
                delivery_location_id: issuingLocationId,
                notes: `Pending confirmation - ${item.chemical_name} (${item.issued_qty} ${item.unit})` + (preparationNotes ? `\nPrep Notes: ${preparationNotes}` : ''),
                created_at: new Date().toISOString()
              })
            
            if (confirmationError) {
              console.error('[v0] Error creating issuance confirmation:', confirmationError)
            } else {
              console.log('[v0] Issuance confirmation entry created successfully')
            }
            
            // AUTO-CREATE TALLY ENTRY: Record the issuance in the tally card system
            // This DEDUCTS from the FROM location's tally (Head Office-Nsawam Stores = location 1)
            console.log('[v0] Creating tally entry for issuance - DEDUCTION from location 1')
            const tallyResult = await recordIssuanceInTally(
              item.chemical_id,
              issuingLocationId,
              item.issued_qty,
              sivNumber || requisitionNo || `ISS-${Date.now()}`,
              currentQccUser?.id || 0,
              `Issued to ${issueTo} (${department}) - ${item.chemical_name}`
            )
            
            if (tallyResult.success) {
              console.log('[v0] Tally entry created:', tallyResult.message)
            } else {
              console.error('[v0] Failed to create tally entry:', tallyResult.error)
            }
          }
        }
      }

      // If quantity was changed, notify the approvers
      const changes = checkQuantityChanges()
      if (changes.length > 0 && quantityChangeReason) {
        await notifyApproversOfQuantityChange(
          currentQccUser?.full_name || currentUser?.email || 'Storekeeper',
          changes,
          quantityChangeReason
        )
      }

      // PDF generation and download
      const pdfData = {
        voucher_number: sivNumber || requisitionNo,
        issue_date: issueDate,
        department,
        issue_to: issueTo,
        issuing_location: issuingLocation,
        requisition_number: requisitionNo,
        batch_number: batchNumber,
        additional_notes: additionalNotes,
        items: items.map(it => ({
          article: it.chemical_name,
          description: it.chemical_name,
          quantity: it.issued_qty,
          unit: it.unit,
          rate: it.rate_ghc,
          unit_price: it.rate_ghc,
          current_stock: it.current_stock,
          amt_ghc: it.amt_ghc,
          amt_gp: it.amt_gp,
        })),
      }

      const pdf = generateStoreIssueVoucherPDF(pdfData)
      downloadPDF(pdf, `Store-Issue-${requisitionNo || sivNumber || 'Voucher'}.pdf`)

      toast.success('Chemical issuance completed and voucher generated')
      onOpenChange(false)
      onIssuanceComplete?.()

      // Reset
      setItems([])
      setSivNumber('')
      setAdditionalNotes('')
      setBatchNumber('')
      setQuantityChangeReason('')
      setPendingSubmit(false)
    } catch (error) {
      console.error('Error in issuance:', error)
      toast.error('Error completing issuance')
    } finally {
      setLoading(false)
    }
  }

  // Notify HO Executive and Accounts Head about quantity changes
  const notifyApproversOfQuantityChange = async (
    storekeeperName: string,
    changes: Array<{chemical_name: string, approved: number, issued: number}>,
    reason: string
  ) => {
    try {
      // Find HO Executive and Accounts Head users
      const { data: hoExecutiveRole } = await supabase
        .from('user_roles')
        .select('id')
        .ilike('name', '%Executive%')
        .maybeSingle()

      const { data: accountsHeadRole } = await supabase
        .from('user_roles')
        .select('id')
        .ilike('name', '%Account%Head%')
        .maybeSingle()

      const approverRoleIds = [hoExecutiveRole?.id, accountsHeadRole?.id].filter(Boolean)

      if (approverRoleIds.length === 0) return

      const { data: approvers } = await supabase
        .from('qcc_users')
        .select('id')
        .in('role_id', approverRoleIds)
        .eq('status', 'active')

      if (!approvers || approvers.length === 0) return

      // Build notification message
      const changesList = changes.map(c => 
        `• ${c.chemical_name}: Approved ${c.approved} → Issued ${c.issued}`
      ).join('\n')

      const notificationMessage = `Storekeeper ${storekeeperName} issued a different quantity than approved for requisition ${requisitionNo}.\n\nChanges:\n${changesList}\n\nReason: ${reason}`

      // Create notifications for each approver
      for (const approver of approvers) {
        await supabase.from('authorization_notifications').insert({
          user_id: approver.id,
          title: 'Quantity Change in Chemical Issuance',
          description: notificationMessage,
          type: 'quantity_change_alert',
          related_request_id: requisition?.id || null,
          read: false,
          action_url: `/requisitions/${requisition?.id}`,
        })
      }

      toast.info('Approvers have been notified of the quantity change')
    } catch (error) {
      console.error('Error notifying approvers:', error)
      // Don't block issuance if notification fails
    }
  }

  // Handle quantity change reason submission
  const handleQuantityChangeReasonSubmit = () => {
    if (!quantityChangeReason.trim()) {
      toast.error('Please provide a reason for the quantity change')
      return
    }
    setShowQuantityChangeDialog(false)
    setPendingSubmit(true)
    processIssuance()
  }

  const hasSafetyNotes = items.some(it => it.safety_notes)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto p-0">
        {/* COCOBOD Header */}
        <div className="text-center py-4 px-6 border-b bg-white sticky top-0 z-10">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-[11px] font-bold tracking-wide text-foreground leading-tight">
                QUALITY CONTROL COMPANY LTD (COCOBOD)
              </p>
              <p className="text-[10px] font-bold tracking-widest text-foreground mt-0.5">
                STORE ISSUE VOUCHER (ALLOCATED STORE)
              </p>
            </div>
            <button
              className="ml-2 p-1 rounded hover:bg-muted"
              onClick={() => onOpenChange(false)}
              aria-label="Expand"
            >
              <Maximize2 className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        </div>

        <div className="px-6 pb-6 pt-4 space-y-4">
          {/* Header Grid — editable fields */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                QCC SL NO. (SIV NUMBER)
              </Label>
              <Input
                value={sivNumber}
                onChange={e => setSivNumber(e.target.value)}
                placeholder="e.g. 0011001"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                ISSUE DATE
              </Label>
              <Input
                type="date"
                value={issueDate}
                onChange={e => setIssueDate(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                DEPARTMENT
              </Label>
              <Input
                value={department}
                onChange={e => setDepartment(e.target.value)}
                placeholder="Department"
                className="h-8 text-xs bg-muted/50"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                ISSUE TO
              </Label>
              {isNonHOUser ? (
                <>
                  <Select
                    value={locationStaff.find((s: any) => s.full_name === issueTo) ? String(locationStaff.find((s: any) => s.full_name === issueTo)?.id) : ''}
                    onValueChange={(selectedStaffId) => {
                      const selectedStaff = locationStaff.find((s: any) => String(s.id) === selectedStaffId)
                      if (selectedStaff) {
                        setIssueTo(selectedStaff.full_name)
                        // Auto-populate issuing location from selected staff's location
                        if (selectedStaff.qcc_locations?.name) {
                          setIssuingLocation(selectedStaff.qcc_locations.name)
                        }
                      }
                    }}
                    disabled={loadingStaff}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={loadingStaff ? 'Loading staff...' : locationStaff.length === 0 ? 'No staff found' : 'Select staff member'} />
                    </SelectTrigger>
                    <SelectContent>
                      {locationStaff.length === 0 && !loadingStaff && (
                        <div className="px-2 py-1.5 text-xs text-muted-foreground">No staff found for this location</div>
                      )}
                      {locationStaff.map((staff: any) => (
                        <SelectItem key={staff.id} value={String(staff.id)}>
                          <span className="font-medium">{staff.full_name}</span>
                          {staff.qcc_locations?.name && (
                            <span className="text-muted-foreground text-[10px] ml-1">({staff.qcc_locations.name})</span>
                          )}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {/* Allow typing if dropdown is empty */}
                  {!loadingStaff && locationStaff.length === 0 && (
                    <Input
                      value={issueTo}
                      onChange={e => setIssueTo(e.target.value)}
                      placeholder="Type officer name manually"
                      className="h-8 text-xs mt-1"
                    />
                  )}
                </>
              ) : (
                <Input
                  value={issueTo}
                  onChange={e => setIssueTo(e.target.value)}
                  placeholder="Officer name"
                  className="h-8 text-xs bg-muted/50"
                />
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                ISSUING LOCATION (FROM)
              </Label>
              <Input
                value={issuingLocation}
                onChange={e => setIssuingLocation(e.target.value)}
                placeholder="Head Office"
                className="h-8 text-xs bg-muted/50"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                REQUISITION NO.
              </Label>
              <Input
                value={requisitionNo}
                onChange={e => setRequisitionNo(e.target.value)}
                placeholder="QC-REQ-00001"
                className="h-8 text-xs bg-muted/50"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                BATCH NUMBER
              </Label>
              <Input
                value={batchNumber}
                onChange={e => setBatchNumber(e.target.value)}
                placeholder="Enter batch number"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                ADDITIONAL NOTES
              </Label>
              <Input
                value={additionalNotes}
                onChange={e => setAdditionalNotes(e.target.value)}
                placeholder="Any notes for this issuance"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                PREPARATION NOTES <span className="text-xs text-muted-foreground">(Research Dept)</span>
              </Label>
              <Textarea
                value={preparationNotes}
                onChange={e => setPreparationNotes(e.target.value)}
                placeholder="Enter preparation notes from Research Department (concentration, dilution ratio, application method, etc.)"
                className="h-16 text-xs resize-none"
              />
            </div>
          </div>

          {/* Safety notes banner */}
          {hasSafetyNotes && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded p-2">
              <AlertCircle className="h-4 w-4 mt-0.5 text-amber-600 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-amber-800">Safety Notes</p>
                {items.filter(it => it.safety_notes).map((it, i) => (
                  <p key={i} className="text-xs text-amber-700">{it.chemical_name}: {it.safety_notes}</p>
                ))}
              </div>
            </div>
          )}

          {/* Articles Table */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2">
              THE FOLLOWING ARTICLES:
            </p>

            {enriching ? (
              <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Loading chemical details...</span>
              </div>
            ) : (
              <div className="border rounded overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/60 border-b">
                      <th className="text-left px-3 py-2 font-semibold text-muted-foreground w-[30%]">
                        Article (Chemical)
                      </th>
                      <th className="text-center px-2 py-2 font-semibold text-muted-foreground w-[14%]">
                        Qty Approved
                      </th>
                      <th className="text-center px-2 py-2 font-semibold text-muted-foreground w-[14%]">
                        Qty Issued
                      </th>
                      <th className="text-center px-2 py-2 font-semibold text-muted-foreground w-[10%]">
                        Unit
                      </th>
                      <th className="text-right px-2 py-2 font-semibold text-muted-foreground w-[16%]">
                        Rate (GHC)
                      </th>
                      <th className="text-right px-2 py-2 font-semibold text-muted-foreground w-[8%]">
                        Amt GHC
                      </th>
                      <th className="text-right px-2 py-2 font-semibold text-muted-foreground w-[8%]">
                        Gp
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={index} className="border-b last:border-0 hover:bg-muted/20">
                        <td className="px-3 py-2">
                          <p className="font-medium text-foreground">{item.chemical_name}</p>
                          <p className="text-muted-foreground text-[10px] mt-0.5">
                            Stock: {item.current_stock} {item.unit}
                            {item.expiry_date && ` • Exp: ${item.expiry_date}`}
                          </p>
                          {item.supplier_name && (
                            <p className="text-muted-foreground text-[10px]">{item.supplier_name}</p>
                          )}
                        </td>
                        {/* Approved qty — read-only display */}
                        <td className="px-2 py-2 text-center">
                          <span className="inline-block px-2 py-1 rounded bg-muted text-muted-foreground font-mono text-xs">
                            {item.quantity}
                          </span>
                        </td>
                        {/* Issued qty — editable only for storekeepers */}
                        <td className="px-2 py-2 text-center">
                          {isStorekeeper ? (
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.issued_qty === 0 ? '' : item.issued_qty}
                              onChange={e => updateItem(index, 'issued_qty', parseFloat(e.target.value) || 0)}
                              className="h-7 text-xs text-center w-full font-mono"
                              placeholder={String(item.quantity)}
                            />
                          ) : (
                            <span className="font-mono">{item.issued_qty || item.quantity}</span>
                          )}
                        </td>
                        {/* Unit — read-only */}
                        <td className="px-2 py-2 text-center text-muted-foreground">{item.unit}</td>
                        {/* Rate — editable only for storekeepers */}
                        <td className="px-2 py-2">
                          {isStorekeeper ? (
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.rate_ghc === 0 ? '' : item.rate_ghc}
                              onChange={e => updateItem(index, 'rate_ghc', parseFloat(e.target.value) || 0)}
                              className="h-7 text-xs text-right w-full font-mono"
                              placeholder="0.00"
                            />
                          ) : (
                            <span className="font-mono">{item.rate_ghc.toFixed(2)}</span>
                          )}
                        </td>
                        {/* Amt GHC — computed */}
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {item.amt_ghc.toLocaleString()}
                        </td>
                        {/* Gp — computed */}
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {String(item.amt_gp).padStart(2, '0')}
                        </td>
                      </tr>
                    ))}

                    {/* Subtotal row */}
                    {items.length > 0 && (
                      <tr className="bg-muted/40 border-t-2 border-border">
                        <td colSpan={5} className="px-3 py-2 text-right font-bold text-xs">
                          SUBTOTAL
                        </td>
                        <td className="px-2 py-2 text-right font-bold font-mono tabular-nums text-xs">
                          {totalGhc.toLocaleString()}
                        </td>
                        <td className="px-2 py-2 text-right font-bold font-mono tabular-nums text-xs">
                          {String(totalGp).padStart(2, '0')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Status indicator - if already issued (duplicate issuance guard) */}
          {issuanceStatus === 'issued' && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 rounded-lg flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-red-900">Duplicate Issuance Prevented</p>
                <p className="text-xs text-red-800 mt-1">
                  This requisition was already issued as voucher <strong>{issuedVoucherNumber}</strong>.
                </p>
                <p className="text-xs text-red-700 mt-1">
                  You cannot issue the same request twice. If you believe this is an error, please contact the Head Office.
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              size="sm"
            >
              Cancel
            </Button>
            {issuanceStatus === 'issued' ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    const pdfData = {
                      sivNumber: issuedVoucherNumber,
                      issueDate: issueDate,
                      department: department,
                      issueTo: issueTo,
                      station: issuingLocation,
                      requisitionNo: requisitionNo,
                      items: items.map(item => ({
                        description: item.chemical_name,
                        quantity: item.issued_qty,
                        unit: item.unit,
                        ledgerFolio: '-',
                        rateGHC: item.rate_ghc,
                        amountGHC: item.amt_ghc,
                        amountGP: item.amt_gp
                      })),
                      totalGHC: items.reduce((sum, i) => sum + i.amt_ghc, 0),
                      totalGP: items.reduce((sum, i) => sum + i.amt_gp, 0)
                    }
                    const pdf = generateStoreIssueVoucherPDF(pdfData)
                    downloadPDF(pdf, `SIV-${issuedVoucherNumber}.pdf`)
                    toast.success('Issued voucher PDF downloaded')
                  }}
                  size="sm"
                  className="gap-2"
                >
                  <Download className="h-4 w-4" />
                  Download Issued Voucher
                </Button>
              </div>
            ) : isStorekeeper ? (
              <Button
                onClick={handleGenerateVoucher}
                disabled={loading || enriching || items.length === 0}
                className="gap-2 bg-primary hover:bg-primary/90"
                size="sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Generate & Issue Voucher
              </Button>
            ) : (
              <Button
                onClick={handleGenerateVoucher}
                disabled={loading || enriching || items.length === 0}
                className="gap-2 bg-primary hover:bg-primary/90"
                size="sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add Chemical Issuance
              </Button>
            )}
          </div>
        </div>
      </DialogContent>

      {/* Quantity Change Reason Dialog */}
      <Dialog open={showQuantityChangeDialog} onOpenChange={setShowQuantityChangeDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <AlertCircle className="h-5 w-5" />
              Quantity Change Detected
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <p className="text-sm text-amber-800 font-medium mb-2">
                The following items have different quantities than approved:
              </p>
              <ul className="space-y-1">
                {quantityChanges.map((change, i) => (
                  <li key={i} className="text-xs text-amber-700 flex justify-between">
                    <span className="font-medium">{change.chemical_name}</span>
                    <span>
                      Approved: <strong>{change.approved}</strong> → Issuing: <strong>{change.issued}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quantity-change-reason" className="text-sm font-semibold">
                Reason for Change <span className="text-destructive">*</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                The Head Office Executive and Accounts Head will be notified of this change.
              </p>
              <Textarea
                id="quantity-change-reason"
                value={quantityChangeReason}
                onChange={(e) => setQuantityChangeReason(e.target.value)}
                placeholder="Please provide a detailed reason for issuing a different quantity than approved (e.g., insufficient stock, damaged units, measurement adjustment, etc.)"
                rows={4}
                className="resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowQuantityChangeDialog(false)
                  setQuantityChangeReason('')
                }}
                size="sm"
              >
                Cancel
              </Button>
              <Button
                onClick={handleQuantityChangeReasonSubmit}
                disabled={!quantityChangeReason.trim()}
                className="bg-amber-600 hover:bg-amber-700"
                size="sm"
              >
                Confirm & Notify Approvers
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  )
}
