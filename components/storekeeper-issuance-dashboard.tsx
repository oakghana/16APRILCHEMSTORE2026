'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils/currency'
import { formatDateToDDMMYYYY } from '@/lib/date-formatter'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Loader2, CheckCircle2, FileText, Download, RefreshCw } from 'lucide-react'
import { PaginationControls } from '@/components/pagination-controls'
import { requisitionToasts, systemToasts } from '@/components/sleek-toast-notifications'
import jsPDF from 'jspdf'
import { addQCCLogoToPDF, generateChemicalIssuanceVoucherPDF, downloadPDF } from '@/lib/pdf-generator'
import { getChemicalRates } from '@/lib/chemical-rate-lookup'
import { normalizeStoreIssueVoucherData, preparePDFData } from '@/lib/store-issue-voucher-data-mapper'
import { StockLevelInfoPanel } from '@/components/stock-level-info-panel'
import { StoreIssueVoucherModal } from '@/components/store-issue-voucher-modal'

interface StorekeeperIssuanceDashboardProps {
  preselectedRequisitionId?: number
  onStartIssuance?: (requisition: any) => void
}

export function StorekeeperIssuanceDashboard({ preselectedRequisitionId, onStartIssuance }: StorekeeperIssuanceDashboardProps = {}) {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [pendingRequisitions, setPendingRequisitions] = useState<any[]>([])
  const [inProgressRequisitions, setInProgressRequisitions] = useState<any[]>([])
  const [issuedRequisitions, setIssuedRequisitions] = useState<any[]>([])
  const [allApprovedRequisitions, setAllApprovedRequisitions] = useState<any[]>([]) // All approved requisitions for record keeping
  const [selectedRequisition, setSelectedRequisition] = useState<any>(null)
  const [isIssueDialogOpen, setIsIssueDialogOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false)
  const [isAlreadyIssued, setIsAlreadyIssued] = useState(false)
  const [storeIssueVoucherOpen, setStoreIssueVoucherOpen] = useState(false)
  const [selectedChemical, setSelectedChemical] = useState<any>(null)
  
  // Pagination state
  const [pendingPage, setPendingPage] = useState(1)
  const [inProgressPage, setInProgressPage] = useState(1)
  const [issuedPage, setIssuedPage] = useState(1)
  const [allApprovedPage, setAllApprovedPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const [issueFormData, setIssueFormData] = useState({
    batch_number: '',
    itemRates: {} as Record<number, number>, // Per-item rates indexed by requisition_item ID
    notes: '',
    date_received: '', // Auto-populated with today's date
    storekeeper_name: '', // Auto-populated with current user name
  })

  useEffect(() => {
    fetchUser()
    fetchRequisitions()
    
    // Auto-refresh every 30 seconds to catch quantity updates from approvals
    const refreshInterval = setInterval(() => {
      console.log('[v0] Auto-refreshing storekeeper dashboard for quantity updates')
      fetchRequisitions()
    }, 30000)
    
    return () => clearInterval(refreshInterval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-open dialog for preselected requisition
  useEffect(() => {
    if (preselectedRequisitionId && pendingRequisitions.length > 0) {
      const req = pendingRequisitions.find((r: any) => r.id === preselectedRequisitionId)
      if (req) {
        handleIssueClick(req)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedRequisitionId, pendingRequisitions])

  const fetchUser = () => {
    const stored = localStorage.getItem('qcc_user')
    if (stored) setUser(JSON.parse(stored))
  }

  const handleDownloadVoucher = async (requisition: any) => {
    try {
      setIsGeneratingPDF(true)
      
      // Extract chemical IDs to fetch rates from store_receipt_vouchers
      const items = requisition.items || requisition.requisition_items || []
      const chemicalIds = items
        .map((item: any) => item.chemical_id)
        .filter((id: number) => id)
      
      // Fetch rates from store_receipt_vouchers table
      const rateMap = await getChemicalRates(chemicalIds)
      
      // Normalize and prepare PDF data with all fields properly mapped
      const normalizedData = await normalizeStoreIssueVoucherData({
        voucherNumber: requisition.voucher_number || `QCC-${requisition.id}`,
        voucher_number: requisition.voucher_number || `QCC-${requisition.id}`,
        department: requisition.department,
        requisition_number: requisition.requisition_number,
        issue_to: requisition.officer_name,
        officer_name: requisition.officer_name,
        officer_rank: requisition.officer_rank,
        date_issued: requisition.updated_at,
        receiving_location_id: user?.location_id || 1,
        items: items.map((item: any) => ({
          quantity: item.quantity || item.quantity_figures || 0,
          unit: item.unit || item.measurement_unit || '',
          description: item.description || item.chemical_name || '',
          article: item.article || item.chemical_name || '',
          rate: rateMap.get(item.chemical_id) || item.unit_price || item.rate || 0,
          unit_price: rateMap.get(item.chemical_id) || item.unit_price || 0,
          current_stock: item.current_stock || 0,
          credit_to_head: item.credit_to_head || '',
          credit_to_item: item.credit_to_item || '',
        })),
      })
      
      // Prepare final PDF data with calculations
      const pdfData = preparePDFData(normalizedData)
      
      // Generate PDF using enhanced function
      const pdf = generateChemicalIssuanceVoucherPDF(pdfData)
      
      // Download
      downloadPDF(pdf, `Chemical-Issuance-${requisition.requisition_number || requisition.id}.pdf`)
      systemToasts.success('Downloaded', `Voucher ${requisition.requisition_number} downloaded successfully`)
    } catch (error) {
      systemToasts.error('Download Failed', 'Failed to generate voucher PDF')
      console.error('PDF generation error:', error)
    } finally {
      setIsGeneratingPDF(false)
    }
  }

  async function fetchRequisitions() {
    try {
      let currentUser: any = null
      try {
        const stored = localStorage.getItem('qcc_user')
        if (stored) currentUser = JSON.parse(stored)
      } catch {}

      if (!currentUser?.id) {
        setPendingRequisitions([])
        return
      }

      // Determine the correct role name to fetch for based on the user's actual role
      const userRole: string = currentUser?.role_name || currentUser?.user_roles?.name || ''
      const isRegionalSK = userRole === 'Regional Store Keeper' || userRole === 'Regional Manager' || userRole.toLowerCase().includes('regional store')
      const isDistrictSK = userRole === 'District Store Keeper' || userRole === 'District Officer' || userRole.toLowerCase().includes('district store')
      const isZonalUser = userRole === 'Zonal Head' || userRole === 'Zonal Officer' || userRole.toLowerCase().includes('zonal')

      let fetchRole: string
      if (isRegionalSK) {
        fetchRole = 'Regional Store Keeper'
      } else if (isDistrictSK) {
        fetchRole = 'District Store Keeper'
      } else if (isZonalUser) {
        fetchRole = 'District Store Keeper' // Zonal users fetch the same scope as district
      } else {
        fetchRole = 'Head Office Central Stores Keeper'
      }

      // Use API endpoint (bypasses RLS with service role) to fetch all approved requisitions
      const res = await fetch('/api/requisitions/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleName: fetchRole,
          userId: currentUser.id,
          locationId: currentUser.location_id,
          zoneId: currentUser.zone_id,
          department: currentUser.department || '',
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to fetch requisitions')

      // The API returns requisitions - fetch full details for each one
      const enrichedApproved = await Promise.all((json.requisitions || []).map(async (req: any) => {
        // Fetch full requisition details with items
        const { data: fullReq } = await supabase
          .from('chemical_requisitions')
          .select(`
            *,
            requisition_items(
              *,
              chemicals(id, name, measurement_unit)
            )
          `)
          .eq('id', req.id)
          .single()

        if (!fullReq) return req

        // Fetch inspection status
        let inspectionStatus = null
        const { data: inspection } = await supabase
          .from('inspection_requests')
          .select('id, status')
          .eq('requisition_id', fullReq.id)
          .maybeSingle()
        
        if (inspection) {
          inspectionStatus = inspection.status
        }

        // Fetch unit prices from chemical_stock for each item
        const enrichedItems = await Promise.all(fullReq.requisition_items.map(async (item: any) => {
          const { data: stock } = await supabase
            .from('chemical_stock')
            .select('unit_price')
            .eq('chemical_id', item.chemical_id)
            .eq('location_id', user?.location_id || 1)
            .single()
          
          return {
            ...item,
            unit_price: stock?.unit_price || 0,
          }
        }))
        
        // Fetch issuance status - check if this requisition has a store issue voucher
        let issuanceStatus: string | null = null
        let issuanceRecord: any = null
        try {
          const { data: existingVoucher } = await supabase
            .from('store_issue_vouchers_new')
            .select('id, voucher_number, stock_deducted')
            .eq('requisition_id', fullReq.id)
            .maybeSingle()

          if (existingVoucher) {
            issuanceStatus = 'completed'
            issuanceRecord = { issue_voucher_number: existingVoucher.voucher_number }
          }
        } catch {
          // silently skip
        }

        return { ...fullReq, requisition_items: enrichedItems, inspection_status: inspectionStatus, issuance_status: issuanceStatus, issuance_record: issuanceRecord }
      }))

      // Exclude requisitions already issued/inactive from pending and in-progress buckets
      // Accept all approved status variants including regional_approved for RSK to issue
      const approvedStatuses = [
        'Approved', 
        'approved', 
        'account_approved', 
        'ho_approved',
        'regional_approved',  // RSK can issue after Regional Manager approval
        'district_approved',  // For district-level issuance
        'zonal_approved',     // For zonal-level issuance
        'hod_approved',       // For HO department-level issuance
        'multi_approval_pending', // HO requisitions pending all three approvals, but can be viewed
      ]
      const notYetIssued = enrichedApproved.filter(req => 
        req.status !== 'issued' && 
        req.status !== 'inactive' && 
        req.status !== 'rejected'
      )
      
      // Pending Issuances: status is one of the approved variants (ready to issue)
      const pending = notYetIssued.filter(req => 
        approvedStatuses.includes(req.status)
      )
      
      // In Progress: Would be set by issuance modal (for future tracking)
      // For now, requisitions not in pending or already issued are considered "other"
      const inProgress: any[] = []
      
      setPendingRequisitions(pending)
      setInProgressRequisitions(inProgress)
      
      // ALL APPROVED tab = only requisitions that have been FULLY issued (audit/record keeping log)
      // This is the complete record of what has been issued — NOT pending items
      // Use the separate issued query below to populate this, not enrichedApproved
      // We'll set it after the issued query runs

      // Fetch issued requisitions — look for status='issued' OR issuance_status='completed' (voucher generated and issued)
      let issuedQuery = supabase
        .from('chemical_requisitions')
        .select(`
          *,
          requisition_items(
            *,
            chemicals(id, name, measurement_unit)
          )
        `)
        .in('status', ['issued', 'inactive'])
        .order('created_at', { ascending: false })
        .limit(100)

      // Scope issued history to the SK's own location (Regional, District, and Zonal users)
      if ((isRegionalSK || isDistrictSK || isZonalUser) && currentUser.location_id) {
        issuedQuery = issuedQuery.eq('location_id', currentUser.location_id)
      }

      const { data: issued, error: issError } = await issuedQuery

      if (issError) throw issError
      setIssuedRequisitions(issued || [])
      
      // All Approved tab = all requisitions with final approved statuses
      // This combines:
      // 1. Already issued (issued/inactive) — from the issued query above
      // 2. Pending issuances (ready to issue but not yet issued) — from enrichedApproved
      // Together they form the complete audit record visible to the SK
      const issuedForRecord = (issued || []).map((r: any) => ({ ...r, _fromIssuedQuery: true }))
      const pendingForRecord = enrichedApproved.filter((r: any) => approvedStatuses.includes(r.status))
      // Merge: issued records take priority over pending (deduplicate by id)
      const allApprovedIds = new Set(issuedForRecord.map((r: any) => r.id))
      const deduped = [
        ...issuedForRecord,
        ...pendingForRecord.filter((r: any) => !allApprovedIds.has(r.id)),
      ]
      setAllApprovedRequisitions(deduped)
    } catch (err) {
      systemToasts.error('Failed to fetch requisitions')
      console.error(err)
    }
  }

  const handleIssueClick = async (requisition: any) => {
    // Check if the chemical batch has head office inspection completed
    try {
      const firstItem = requisition.requisition_items?.[0]
      const chemicalId = firstItem?.chemical_id || firstItem?.chemical?.id
      
      if (chemicalId) {
        // Find the batch inspection for this chemical
        const { data: batchInspections } = await supabase
          .from('inspection_batches')
          .select('*')
          .eq('chemical_id', chemicalId)
          .order('created_at', { ascending: false })
          .limit(1)
        
        const latestBatch = batchInspections?.[0]
        
        // Only block if a batch exists AND is explicitly locked (not yet inspected)
        // If no batch record exists, allow issuance to proceed (older chemicals may not have inspection records)
        if (latestBatch && !latestBatch?.unlocked_at) {
          systemToasts.error(
            'Inspection Pending',
            'Head Office inspection must be completed before issuance. Please contact the inspection team.'
          )
          return
        }
        
        // Only block if batch exists and research is explicitly pending (not null)
        if (latestBatch && latestBatch.research_approval_status && latestBatch.research_approval_status !== 'approved') {
          systemToasts.error(
            'Research Approval Pending',
            'Research department must approve the inspection details before issuance. Please contact Research department.'
          )
          return
        }
      }
    } catch (err) {
      console.warn('[v0] Error checking batch inspection status:', err)
    }
    
    setSelectedRequisition(requisition)
    
    // Extract first chemical from requisition to pass to modal
    if (requisition.requisition_items && requisition.requisition_items.length > 0) {
      const firstItem = requisition.requisition_items[0]
      const chem = firstItem.chemical || firstItem.chemicals
      
      // Prepare chemical data for the modal
      setSelectedChemical({
        id: chem.id,
        name: chem.name,
        measurement_unit: chem.measurement_unit || 'units',
        current_stock: firstItem.stock_on_hand || 0,
        safety_notes: chem.safety_notes,
      })
      
      // Open the Store Issue Voucher Modal instead of the old dialog
      setStoreIssueVoucherOpen(true)
    } else {
      systemToasts.error('No items found in requisition')
      return
    }
    
    // Check if this requisition has already been issued to prevent double issuance
    console.log('[v0] Checking if requisition has been issued:', requisition.id)
    try {
      const { data: existingIssuance, error: checkError } = await supabase
        .from('store_issue_vouchers_new')
        .select('id, voucher_number')
        .eq('requisition_id', requisition.id)
        .maybeSingle()

      if (checkError && !checkError.message.includes('does not exist')) {
        console.warn('[v0] Error checking issuance status:', checkError)
      }

      if (existingIssuance) {
        console.log('[v0] Requisition already issued - setting isAlreadyIssued flag')
        setIsAlreadyIssued(true)
      } else {
        setIsAlreadyIssued(false)
      }
    } catch (err) {
      console.warn('[v0] Error checking issuance:', err)
      setIsAlreadyIssued(false)
    }
    
    // Fetch unit prices from store_receipt_vouchers for each chemical
    const itemRates: Record<number, number> = {}
    
    try {
      for (const item of requisition.requisition_items || []) {
        const chemicalId = item.chemical_id || item.chemical?.id
        if (chemicalId) {
          // Query store_receipt_vouchers for the unit price of this chemical
          const { data: vouchers } = await supabase
            .from('store_receipt_vouchers')
            .select('unit_price')
            .eq('chemical_id', chemicalId)
            .order('receipt_date', { ascending: false })
            .limit(1)
            .single()
          
          // Use the most recent unit price from voucher, or fallback to requisition rate
          itemRates[item.id] = vouchers?.unit_price || item.unit_price || 0
        }
      }
    } catch (err) {
      console.warn('[v0] Error fetching unit prices from store_receipt_vouchers:', err)
      // Fallback: use rates from requisition items
      requisition.requisition_items.forEach((item: any) => {
        itemRates[item.id] = item.unit_price || 0
      })
    }
    
    setIssueFormData({ 
      batch_number: '', 
      itemRates, 
      notes: '',
      date_received: new Date().toISOString().split('T')[0], // Auto-populate today's date
      storekeeper_name: user?.full_name || user?.name || '', // Auto-populate current user name
    })
  }

  const handleGenerateVoucher = async () => {
    if (!selectedRequisition || !issueFormData.batch_number) {
      systemToasts.error('Required Field Missing', 'Please enter a batch number for this issuance')
      return
    }

    setIsGeneratingPDF(true)

    try {
      console.log('[v0] Starting voucher generation for requisition:', selectedRequisition.id)
      
      // CRITICAL: Check if this requisition has already been issued to prevent duplicates
      console.log('[v0] Checking for existing issuance records for requisition ID:', selectedRequisition.id)
      const { data: existingIssuance, error: checkError } = await supabase
        .from('store_issue_vouchers_new')
        .select('id, voucher_number, issued_at')
        .eq('requisition_id', selectedRequisition.id)
        .order('issued_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (checkError && !checkError.message.includes('does not exist')) {
        console.error('[v0] Error checking for existing issuance:', checkError)
      }

      if (existingIssuance) {
        console.warn('[v0] DUPLICATE PREVENTION TRIGGERED - Requisition already issued')
        console.warn('[v0] Existing voucher:', existingIssuance.voucher_number, 'issued at:', existingIssuance.issued_at)
        systemToasts.warning(
          'Already Issued',
          `This requisition (${selectedRequisition.requisition_number}) was already issued as voucher ${existingIssuance.voucher_number}. Double issuance prevented.`
        )
        setIsIssueDialogOpen(false)
        setIsGeneratingPDF(false)
        return
      }

      console.log('[v0] No existing issuance found - proceeding with voucher generation')
      
      // Generate voucher number
      const { count, error: countError } = await supabase
        .from('store_issue_vouchers_new')
        .select('id', { count: 'exact' })

      if (countError && !countError.message.includes('does not exist')) {
        console.error('[v0] Error getting voucher count:', countError)
      }

      const voucherNumber = `QCC-SL-${String((count || 0) + 1).padStart(7, '0')}`
      console.log('[v0] Generated voucher number:', voucherNumber)

      // Calculate totals using per-item rates
      let totalAmountGhc = 0
      let totalAmountGp = 0

      selectedRequisition.requisition_items.forEach((item: any) => {
        const itemRate = issueFormData.itemRates[item.id] || 0
        const itemTotal = itemRate * (item.quantity_figures || 0)
        totalAmountGhc += Math.floor(itemTotal)
        totalAmountGp += (itemTotal % 1) * 100
      })

      console.log('[v0] Calculated totals - GHC:', totalAmountGhc, 'GP:', totalAmountGp)

      // Create voucher in database
      console.log('[v0] Inserting voucher record into store_issue_vouchers_new')
      const { data: voucher, error: vError } = await supabase
        .from('store_issue_vouchers_new')
        .insert([
          {
            voucher_number: voucherNumber,
            requisition_id: selectedRequisition.id,
            location_id: user?.location_id || 1,
            department: selectedRequisition.department,
            issue_to: selectedRequisition.officer_name,
            issued_by: user?.id,
            issued_at: new Date().toISOString(),
            total_amount_ghc: totalAmountGhc,
            total_amount_gp: totalAmountGp,
          },
        ])
        .select()
        .single()

      if (vError) {
        console.error('[v0] Voucher insert error:', vError)
        throw new Error(`Failed to create voucher: ${vError.message}`)
      }

      console.log('[v0] Voucher record created successfully:', voucher.id)

      // Generate PDF
      console.log('[v0] Generating PDF for voucher:', voucherNumber)
      const pdf = new jsPDF()
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      let yPosition = addQCCLogoToPDF(pdf as any, 12, 18, pageWidth) + 2

      // Header
      pdf.setFontSize(14)
      pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition, { align: 'center' })
      yPosition += 8
      pdf.setFontSize(12)
      pdf.text('STORE ISSUE VOUCHER (ALLOCATED STORE)', pageWidth / 2, yPosition, { align: 'center' })
      yPosition += 10

      // Voucher details
      pdf.setFontSize(10)
      pdf.text(`QCC SL No. ${voucherNumber}`, pageWidth - 30, 20)
      pdf.text(`DEPARTMENT: ${selectedRequisition.department}`, 20, yPosition)
      yPosition += 6
      pdf.text(`STATION: ${selectedRequisition.officer_rank}`, 20, yPosition)
      yPosition += 6
      pdf.text(`Issue To: ${selectedRequisition.officer_name}`, 20, yPosition)
      yPosition += 6
      pdf.text(`Date Issued: ${formatDateToDDMMYYYY(new Date())}`, 20, yPosition)
      yPosition += 12

      // Table headers - Ledger Folio removed
      pdf.setFont(undefined, 'bold')
      pdf.text('Quantity', 20, yPosition)
      pdf.text('Unit', 50, yPosition)
      pdf.text('Article (Chemical)', 75, yPosition)
      pdf.text('Rate (GHC)', 145, yPosition)
      pdf.text('Amount (GHC)', 175, yPosition)
      yPosition += 8

      // Table content
      pdf.setFont(undefined, 'normal')
      selectedRequisition.requisition_items.forEach((item: any) => {
        const itemRate = issueFormData.itemRates[item.id] || 0
        const itemAmount = itemRate * (item.quantity_figures || 0)
        const chem = item.chemical || item.chemicals
        pdf.text(item.quantity_figures?.toString() || '', 20, yPosition)
        pdf.text(chem?.measurement_unit || '', 50, yPosition)
        pdf.text(chem?.name?.substring(0, 50) || item.description?.substring(0, 50) || '', 75, yPosition)
        pdf.text(itemRate.toFixed(2), 145, yPosition)
        pdf.text(itemAmount.toFixed(2), 175, yPosition)
        yPosition += 6
        if (yPosition > pageHeight - 30) {
          pdf.addPage()
          yPosition = 20
        }
      })

      // Totals
      yPosition += 6
      pdf.setFont(undefined, 'bold')
      pdf.text(`TOTAL: GHC ${totalAmountGhc}.${totalAmountGp.toString().padStart(2, '0')}`, 180, yPosition, { align: 'right' })

      // Signatures
      yPosition = pageHeight - 40
      pdf.setFont(undefined, 'normal')
      pdf.text('_________________________', 20, yPosition)
      pdf.text('Storekeeper Signature', 20, yPosition + 4)

      pdf.text('_________________________', 120, yPosition)
      pdf.text('Receiving Officer Signature', 120, yPosition + 4)

      pdf.text('Store Form 4', pageWidth / 2, pageHeight - 8, { align: 'center' })

      // Save PDF and update record
      const pdfBlob = pdf.output('blob')
      const fileName = `${voucherNumber}.pdf`
      console.log('[v0] PDF generated successfully, size:', pdfBlob.size, 'bytes')

      // Update voucher with PDF URL
      console.log('[v0] Updating voucher with PDF URL')
      const { error: pdfUpdateError } = await supabase
        .from('store_issue_vouchers_new')
        .update({ pdf_url: `vouchers/${fileName}` })
        .eq('id', voucher.id)
      
      if (pdfUpdateError) {
        console.error('[v0] Error updating PDF URL:', pdfUpdateError)
      }

      // Create issuance record to prevent double issuance
      console.log('[v0] Creating issuance record for audit trail')
      const { error: issuanceError } = await supabase
        .from('issuance_records')
        .insert([
          {
            requisition_id: selectedRequisition.id,
            status: 'completed',
            issued_by_id: user?.id,
            issued_date: new Date().toISOString(),
            issue_voucher_number: voucherNumber,
            issued_location_id: user?.location_id,
          },
        ])

      if (issuanceError) {
        console.error('[v0] Warning - issuance record creation failed:', issuanceError)
        // Continue anyway - voucher is created, this is just a safety record
      } else {
        console.log('[v0] Issuance record created successfully')
      }

      // Update requisition status to 'issued'
      console.log('[v0] Updating requisition status to issued')
      const { error: statusError } = await supabase
        .from('chemical_requisitions')
        .update({ 
          status: 'issued',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedRequisition.id)

      if (statusError) {
        console.error('[v0] Error updating requisition status:', statusError)
        throw new Error(`Failed to update requisition status: ${statusError.message}`)
      }

      console.log('[v0] Requisition status updated to issued')

      // Create a chemical_issuances record so the destination DSK/RSK can see it
      const firstItem = selectedRequisition.requisition_items?.[0]
      const chemicalId = firstItem?.chemical_id || firstItem?.chemical?.id || null
      const quantityIssued = firstItem?.quantity_figures || firstItem?.quantity_issued || 0
      
      console.log('[v0] Creating chemical_issuances record - chemical:', chemicalId, 'qty:', quantityIssued)
      
      if (chemicalId) {
        // First, check if an issuance record already exists for this requisition
        const { data: existingIssuance, error: checkError } = await supabase
          .from('chemical_issuances')
          .select('id')
          .eq('requisition_number', selectedRequisition.requisition_number)
          .maybeSingle()

        if (checkError && !checkError.message.includes('does not exist')) {
          console.warn('[v0] Error checking existing issuance:', checkError)
        }
        
        if (existingIssuance?.id) {
          // UPDATE existing record instead of creating a duplicate
          console.log('[v0] Updating existing chemical_issuances record:', existingIssuance.id)
          const { error: ciError } = await supabase
            .from('chemical_issuances')
            .update({
              number_of_units: quantityIssued,
              issued_by: user?.id,
              issued_date: new Date().toISOString().split('T')[0],
              notes: `Voucher: ${voucherNumber}. Batch: ${issueFormData.batch_number}`,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingIssuance.id)
          if (ciError) {
            console.error('[v0] Error updating chemical_issuances record:', ciError)
          } else {
            console.log('[v0] Chemical issuances record updated successfully')
          }
        } else {
          // CREATE new record if none exists
          console.log('[v0] Creating new chemical_issuances record')
          const { error: ciError } = await supabase
            .from('chemical_issuances')
            .insert([{
              requisition_number: selectedRequisition.requisition_number,
              chemical_id: chemicalId,
              number_of_units: quantityIssued,
              issued_by: user?.id,
              issued_to: selectedRequisition.requested_by || null,
              from_location_id: user?.location_id || null,
              to_location_id: selectedRequisition.location_id || null,
              issuance_date: new Date().toISOString().split('T')[0],
              confirmed: false,
              purpose: selectedRequisition.purpose || '',
              notes: `Voucher: ${voucherNumber}. Batch: ${issueFormData.batch_number}`,
            }])
          if (ciError) {
            console.error('[v0] Error creating chemical_issuances record:', ciError)
          } else {
            console.log('[v0] Chemical issuances record created successfully')
          }
        }
      }

      // Insert in-app notification for the requester about issuance
      console.log('[v0] Sending notification to requester')
      if (selectedRequisition.requested_by || selectedRequisition.requester?.id) {
        const requesterId = selectedRequisition.requested_by || selectedRequisition.requester?.id
        await supabase.from('authorization_notifications' as any).insert({
          user_id: requesterId,
          title: `Chemicals Issued — Voucher ${voucherNumber}`,
          description: `Your requisition ${selectedRequisition.requisition_number} has been issued. Voucher: ${voucherNumber}. Please collect from the store.`,
          type: 'issuance_confirmation',
          related_request_id: selectedRequisition.id,
          action_url: '/dashboard?tab=my-approved',
          read: false,
        }).catch((err) => {
          console.warn('[v0] Error sending notification:', err)
          return null
        })
      }

      // Download PDF
      console.log('[v0] Triggering PDF download for:', fileName)
      const url = window.URL.createObjectURL(pdfBlob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()

      console.log('[v0] Voucher generation completed successfully')
      
      // Create comprehensive success toast
      systemToasts.success(
        'Voucher Generated Successfully',
        `Voucher ${voucherNumber} created for ${selectedRequisition.requisition_number}. Total: GHC ${totalAmountGhc}.${totalAmountGp.toString().padStart(2, '0')}`
      )
      
      // Close dialog
      setIsIssueDialogOpen(false)
      
      // Refresh requisitions list
      fetchRequisitions()
      
      console.log('[v0] Dialog closed and requisitions refreshed')
    } catch (err: any) {
      console.error('[v0] Voucher generation failed with error:', err)
      systemToasts.error('Voucher Generation Failed', err.message || 'Unknown error occurred')
    } finally {
      setIsGeneratingPDF(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-2xl font-bold text-green-900">Storekeeper Issuance Dashboard</h2>
            <p className="text-sm text-green-700 mt-1">Issue approved chemical requisitions and generate vouchers</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              console.log('[v0] Manual refresh triggered by storekeeper')
              fetchRequisitions()
            }}
            disabled={isLoading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
        {user?.location_id && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-medium bg-green-200 text-green-900 px-3 py-1 rounded-full">
              Location: {user?.qcc_locations?.name || user?.location_name || `Location ${user.location_id}`}
            </span>
            {user?.region_name && (
              <span className="text-xs font-medium bg-blue-100 text-blue-900 px-3 py-1 rounded-full">
                Region: {user.region_name}
              </span>
            )}
          </div>
        )}
      </div>

      <Tabs defaultValue="pending" className="space-y-4">
        <TabsList className="flex flex-wrap gap-1 h-auto w-full justify-start">
          <TabsTrigger value="pending" className="text-xs sm:text-sm py-2">
            <span className="hidden sm:inline">Pending Issuances</span>
            <span className="sm:hidden">Pending</span>
            <Badge variant="secondary" className="ml-1 sm:ml-2">
              {pendingRequisitions.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="in-progress" className="text-xs sm:text-sm py-2">
            In Progress
            <Badge variant="outline" className="ml-1 sm:ml-2">
              {inProgressRequisitions.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="issued" className="text-xs sm:text-sm py-2">
            Issued
            <Badge variant="secondary" className="ml-1 sm:ml-2">
              {issuedRequisitions.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="all-approved" className="text-xs sm:text-sm py-2">
            All Approved
            <Badge variant="outline" className="ml-1 sm:ml-2 bg-blue-50 text-blue-700">
              {allApprovedRequisitions.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Pending Requisitions */}
        <TabsContent value="pending" className="space-y-4">
          {pendingRequisitions.length === 0 ? (
            <Alert>
              <AlertDescription>No pending requisitions to issue</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {/* Calculate pagination for pending */}
              {(() => {
                const totalPages = Math.ceil(pendingRequisitions.length / itemsPerPage)
                const startIdx = (pendingPage - 1) * itemsPerPage
                const endIdx = startIdx + itemsPerPage
                const paginatedItems = pendingRequisitions.slice(startIdx, endIdx)
                
                return (
                  <>
                    <div className="grid gap-4">
                      {paginatedItems.map(req => (
                        <Card key={req.id}>
                          <CardHeader>
                            <div className="flex items-center justify-between">
                              <div>
                                <CardTitle className="text-lg">{req.requisition_number}</CardTitle>
                                <CardDescription>
                                  Officer: {req.officer_name} • Department: {req.department}
                                </CardDescription>
                              </div>
                              <Badge>Approved</Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {/* Stock Level Information */}
                            {req.requisition_items?.length > 0 && (
                              <StockLevelInfoPanel
                                chemicalIds={req.requisition_items.map((item: any) => item.chemical_id).filter(Boolean)}
                                locationId={user?.location_id}
                                showAggregated={true}
                                className="mb-3"
                              />
                            )}

                            {/* Items List — chemical alias from fetch API join */}
                            <div className="space-y-2">
                              <p className="font-medium text-sm text-muted-foreground">Items ({req.requisition_items?.length || 0}):</p>
                              {req.requisition_items?.length > 0 ? (
                                <div className="border rounded-lg divide-y">
                                  {req.requisition_items.map((item: any, idx: number) => {
                                    const chem = item.chemical || item.chemicals
                                    // Use approved quantity (quantity_figures) or fall back to issued quantity
                                    const displayQty = item.quantity_figures || item.quantity_issued || item.quantity || 0
                                    console.log('[v0] Displaying requisition item:', { 
                                      name: chem?.name, 
                                      quantity_figures: item.quantity_figures,
                                      quantity_issued: item.quantity_issued,
                                      quantity: item.quantity,
                                      displayQty
                                    })
                                    return (
                                      <div key={item.id || idx} className="flex items-start justify-between p-3 hover:bg-slate-50/50">
                                        <div className="flex-1 min-w-0">
                                          <p className="font-medium text-sm text-foreground">{chem?.name || item.description || 'Unknown Chemical'}</p>
                                          {item.description && chem?.name && item.description !== chem.name && (
                                            <p className="text-xs text-muted-foreground">{item.description}</p>
                                          )}
                                          {item.works_order_no && (
                                            <p className="text-xs text-muted-foreground">Works Order: {item.works_order_no}</p>
                                          )}
                                        </div>
                                        <div className="text-right shrink-0 ml-3">
                                          <p className="font-semibold text-sm">{displayQty} {chem?.measurement_unit || 'units'}</p>
                                          {item.unit_rate > 0 && (
                                            <p className="text-xs text-muted-foreground">Rate: GH₵{item.unit_rate?.toFixed(2)}</p>
                                          )}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              ) : (
                                <p className="text-xs text-muted-foreground italic p-2">No item details available</p>
                              )}
                            </div>

                            {req.notes && (
                              <div className="text-sm p-2 bg-blue-50 border border-blue-200 rounded">
                                <p className="font-medium">Notes:</p>
                                <p>{req.notes}</p>
                              </div>
                            )}

                            {/* Inspection status indicator */}
                            {req.inspection_status && (
                              <div className={`text-sm p-2 border rounded ${
                                req.inspection_status === 'completed' 
                                  ? 'bg-green-50 border-green-200' 
                                  : 'bg-amber-50 border-amber-200'
                              }`}>
                                <p className="font-medium">
                                  {req.inspection_status === 'completed' 
                                    ? '✓ Batch Inspection Completed' 
                                    : `⚠ Batch Inspection ${req.inspection_status}`}
                                </p>
                                {req.inspection_status !== 'completed' && (
                                  <p className="text-xs">Waiting for all inspection teams to confirm</p>
                                )}
                              </div>
                            )}

                            {/* Issuance status indicator — in progress */}
                            {req.issuance_status && req.issuance_status !== 'completed' && (
                              <div className="text-sm p-2 border rounded bg-blue-50 border-blue-200">
                                <p className="font-medium text-blue-900">
                                  Issuance In Progress
                                </p>
                                <p className="text-xs text-blue-700">This requisition is already being processed (status: {req.issuance_status})</p>
                              </div>
                            )}

                            {/* Issued/Locked indicator — completed */}
                            {(req.status === 'inactive' || req.issuance_status === 'completed') && (
                              <div className="text-sm p-2 border rounded bg-green-50 border-green-300">
                                <p className="font-medium text-green-900 flex items-center gap-2">
                                  <CheckCircle2 className="h-4 w-4" />
                                  Issuance Complete — Voucher Already Generated
                                </p>
                                <p className="text-xs text-green-700">
                                  {req.issuance_status === 'completed'
                                    ? `Voucher: ${req.issuance_record?.issue_voucher_number || 'Generated'}`
                                    : 'This requisition has been issued and locked to prevent double issuance.'}
                                </p>
                              </div>
                            )}

                            <Button
                              onClick={() => handleIssueClick(req)}
                              className="w-full gap-2"
                              disabled={
                                req.status === 'inactive' ||
                                req.issuance_status === 'completed' ||
                                (req.inspection_status && req.inspection_status !== 'completed')
                              }
                            >
                              <FileText className="h-4 w-4" />
                              {req.status === 'inactive' || req.issuance_status === 'completed'
                                ? 'Voucher Already Issued'
                                : 'Issue & Generate Voucher'}
                            </Button>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    
                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <PaginationControls
                        currentPage={pendingPage}
                        totalPages={totalPages}
                        itemsPerPage={itemsPerPage}
                        totalItems={pendingRequisitions.length}
                        startIdx={startIdx}
                        endIdx={endIdx}
                        onPageChange={setPendingPage}
                        onItemsPerPageChange={setItemsPerPage}
                      />
                    )}
                  </>
                )
              })()}
            </div>
          )}
        </TabsContent>

        {/* In Progress Requisitions */}
        <TabsContent value="in-progress" className="space-y-4">
          {inProgressRequisitions.length === 0 ? (
            <Alert>
              <AlertDescription>No requisitions currently in progress</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {(() => {
                const totalPages = Math.ceil(inProgressRequisitions.length / itemsPerPage)
                const startIdx = (inProgressPage - 1) * itemsPerPage
                const endIdx = startIdx + itemsPerPage
                const paginatedItems = inProgressRequisitions.slice(startIdx, endIdx)
                
                return (
                  <>
                    <div className="grid gap-4">
                      {paginatedItems.map(req => (
                <Card key={req.id} className="border-amber-200 bg-amber-50/30">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-lg">{req.requisition_number}</CardTitle>
                        <CardDescription>
                          Officer: {req.officer_name} • Department: {req.department}
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300">
                        In Progress
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="text-sm p-3 bg-amber-100 border border-amber-200 rounded text-amber-900">
                      <p className="font-medium mb-1">⏳ Being Processed</p>
                      <p className="text-xs">Status: {req.issuance_status}</p>
                      <p className="text-xs mt-1">This requisition is currently being worked on. It will move to the Issued tab once completed.</p>
                    </div>
                    <div className="text-sm">
                      <p><strong>Items:</strong> {req.requisition_items?.length}</p>
                      <p><strong>Total Qty:</strong> {req.requisition_items?.reduce((sum: number, item: any) => sum + item.quantity_required, 0) || 0}</p>
                    </div>
                  </CardContent>
                </Card>
                      ))}
                    </div>
                    
                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <PaginationControls
                        currentPage={inProgressPage}
                        totalPages={totalPages}
                        itemsPerPage={itemsPerPage}
                        totalItems={inProgressRequisitions.length}
                        startIdx={startIdx}
                        endIdx={endIdx}
                        onPageChange={setInProgressPage}
                        onItemsPerPageChange={setItemsPerPage}
                      />
                    )}
                  </>
                )
              })()}
            </div>
          )}
        </TabsContent>

        {/* Issued Requisitions */}
        <TabsContent value="issued" className="space-y-4">
          {issuedRequisitions.length === 0 ? (
            <Alert>
              <AlertDescription>No issued requisitions yet</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {(() => {
                const totalPages = Math.ceil(issuedRequisitions.length / itemsPerPage)
                const startIdx = (issuedPage - 1) * itemsPerPage
                const endIdx = startIdx + itemsPerPage
                const paginatedItems = issuedRequisitions.slice(startIdx, endIdx)
                
                return (
                  <>
                    <div className="grid gap-4">
                      {paginatedItems.map(req => (
                        <Card key={req.id} className="opacity-75">
                          <CardHeader>
                            <div className="flex items-center justify-between">
                              <div>
                                <CardTitle className="text-lg">{req.requisition_number}</CardTitle>
                                <CardDescription>
                                  Officer: {req.officer_name} • Department: {req.department}
                                </CardDescription>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleDownloadVoucher(req)}
                                  className="gap-1"
                                >
                                  <Download className="h-4 w-4" />
                                  Download
                                </Button>
                                <Badge className="gap-1">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Issued
                                </Badge>
                              </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-muted-foreground">
                            Issued: {formatDateToDDMMYYYY(req.updated_at)}
                          </p>
                        </CardContent>
                      </Card>
                        ))}
                      </div>
                    
                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <PaginationControls
                        currentPage={issuedPage}
                        totalPages={totalPages}
                        itemsPerPage={itemsPerPage}
                        totalItems={issuedRequisitions.length}
                        startIdx={startIdx}
                        endIdx={endIdx}
                        onPageChange={setIssuedPage}
                        onItemsPerPageChange={setItemsPerPage}
                      />
                    )}
                  </>
                )
              })()}
            </div>
          )}
        </TabsContent>
        
        {/* All Approved Requisitions - Record Keeping */}
        <TabsContent value="all-approved" className="space-y-4">
          <Alert className="bg-blue-50 border-blue-200">
            <AlertDescription className="text-blue-800">
              Complete record of all approved chemical requisitions for audit and record keeping purposes.
            </AlertDescription>
          </Alert>
          {allApprovedRequisitions.length === 0 ? (
            <Alert>
              <AlertDescription>No approved requisitions found</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-3">
              {/* Summary Table */}
              <div className="rounded-md border overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Req No.</th>
                      <th className="px-3 py-2 text-left font-medium">Officer</th>
                      <th className="px-3 py-2 text-left font-medium">Department</th>
                      <th className="px-3 py-2 text-left font-medium">Status</th>
                      <th className="px-3 py-2 text-left font-medium">Date</th>
                      <th className="px-3 py-2 text-left font-medium">Items</th>
                      <th className="px-3 py-2 text-left font-medium">Chemicals / Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {allApprovedRequisitions.map(req => {
                      const itemCount = req.requisition_items?.length || 0
                      const chemicalQtyRows = (req.requisition_items || []).map((item: any) => {
                        const chem = item.chemical || item.chemicals
                        const qty = item.quantity_figures ?? item.quantity_issued ?? item.quantity ?? 0
                        const unit = chem?.measurement_unit || item.unit || 'units'
                        return `${chem?.name || item.description || 'Chemical'} (${qty} ${unit})`
                      })
                      const isIssued = req.status === 'issued' || req.status === 'inactive'
                      const isPending = ['regional_approved', 'district_approved', 'zonal_approved', 'approved', 'account_approved', 'ho_approved'].includes(req.status)
                      const statusLabel: Record<string, string> = {
                        issued: 'Issued',
                        inactive: 'Issued',
                        approved: 'Approved',
                        regional_approved: 'Approved (Regional)',
                        district_approved: 'Approved (District)',
                        zonal_approved: 'Approved (Zonal)',
                        account_approved: 'Approved (Accounts)',
                        ho_approved: 'Approved (HO)',
                        pending: 'Pending',
                        rejected: 'Rejected',
                      }
                      const displayStatus = statusLabel[req.status] ?? req.status?.replace(/_/g, ' ')
                      return (
                        <tr key={req.id} className={isIssued ? 'bg-green-50/50' : isPending ? '' : ''}>
                          <td className="px-3 py-2 font-mono text-xs">{req.requisition_number}</td>
                          <td className="px-3 py-2">{req.officer_name || '-'}</td>
                          <td className="px-3 py-2">{req.department || '-'}</td>
                          <td className="px-3 py-2">
                            <Badge 
                              variant="outline"
                              className={
                                isIssued
                                  ? 'border-green-300 text-green-700 bg-green-50'
                                  : isPending
                                  ? 'border-amber-300 text-amber-700 bg-amber-50'
                                  : req.status === 'rejected'
                                  ? 'border-red-300 text-red-700 bg-red-50'
                                  : ''
                              }
                            >
                              {displayStatus}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground text-xs">
                            {formatDateToDDMMYYYY(req.created_at)}
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant="outline">{itemCount} item{itemCount !== 1 ? 's' : ''}</Badge>
                          </td>
                          <td className="px-3 py-2 align-top">
                            {chemicalQtyRows.length === 0 ? (
                              <span className="text-xs text-muted-foreground">-</span>
                            ) : (
                              <div className="space-y-1 text-xs">
                                {chemicalQtyRows.slice(0, 2).map((line: string) => (
                                  <div key={line}>{line}</div>
                                ))}
                                {chemicalQtyRows.length > 2 && (
                                  <div className="text-muted-foreground">+{chemicalQtyRows.length - 2} more</div>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground text-right">
                Total: {allApprovedRequisitions.length} approved requisition{allApprovedRequisitions.length !== 1 ? 's' : ''}
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Issue Dialog */}
      <Dialog open={isIssueDialogOpen} onOpenChange={(open) => {
        setIsIssueDialogOpen(open)
        if (!open) {
          setIsAlreadyIssued(false)
        }
      }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Issue Chemical Requisition</DialogTitle>
            <DialogDescription>
              Complete issuance details for {selectedRequisition?.requisition_number}
            </DialogDescription>
          </DialogHeader>

          {selectedRequisition && (
            <div className="space-y-6">
              {/* Auto-populated fields */}
              {/* Requisition summary */}
              <div className="p-4 bg-muted rounded-lg grid grid-cols-2 gap-2 text-sm">
                <div><span className="font-semibold text-muted-foreground">Officer:</span> {selectedRequisition.officer_name}</div>
                <div><span className="font-semibold text-muted-foreground">Department:</span> {selectedRequisition.department}</div>
                <div><span className="font-semibold text-muted-foreground">Requisition No:</span> {selectedRequisition.requisition_number}</div>
                <div><span className="font-semibold text-muted-foreground">Date:</span> {formatDateToDDMMYYYY(selectedRequisition.created_at)}</div>
              </div>

              {/* Chemical Items Table */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Chemicals to Issue</Label>
                <div className="border rounded-lg divide-y max-h-52 overflow-y-auto">
                  {selectedRequisition.requisition_items?.map((item: any) => {
                    const chem = item.chemical || item.chemicals
                    return (
                      <div key={item.id} className="p-3 flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{chem?.name || item.description || 'Unknown Chemical'}</p>
                          <div className="flex flex-wrap gap-2 mt-1">
                            <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                              {item.quantity_figures} {chem?.measurement_unit || 'units'}
                            </span>
                            {item.stock_on_hand != null && (
                              <span className={`text-xs px-2 py-0.5 rounded ${item.stock_on_hand >= item.quantity_figures ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                Stock: {item.stock_on_hand} {chem?.measurement_unit || ''}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={issueFormData.itemRates[item.id] || ''}
                            onChange={e => setIssueFormData({
                              ...issueFormData,
                              itemRates: {
                                ...issueFormData.itemRates,
                                [item.id]: parseFloat(e.target.value) || 0
                              }
                            })}
                            placeholder="Rate GH��"
                            className="w-28 text-sm text-right"
                          />
                          <p className="text-xs text-muted-foreground mt-1">unit rate</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Issuance Details */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="batch_number">Batch Number *</Label>
                  <Input
                    id="batch_number"
                    value={issueFormData.batch_number}
                    onChange={e => setIssueFormData({ ...issueFormData, batch_number: e.target.value })}
                    placeholder="Enter batch number"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="notes">Additional Notes</Label>
                <Input
                  id="notes"
                  value={issueFormData.notes}
                  onChange={e => setIssueFormData({ ...issueFormData, notes: e.target.value })}
                  placeholder="Any notes for this issuance"
                />
              </div>

              <Button
                onClick={handleGenerateVoucher}
                disabled={isGeneratingPDF || isAlreadyIssued}
                size="lg"
                className={`w-full gap-2 ${isAlreadyIssued ? 'opacity-50 cursor-not-allowed' : ''}`}
                title={isAlreadyIssued ? 'This requisition has already been issued. No duplicate vouchers allowed.' : 'Generate and issue a voucher for this requisition'}
              >
                {isGeneratingPDF && <Loader2 className="h-4 w-4 animate-spin" />}
                <Download className="h-4 w-4" />
                {isAlreadyIssued ? 'Already Issued' : 'Generate & Issue Voucher'}
              </Button>
              {isAlreadyIssued && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-sm text-amber-800">
                    <span className="font-semibold">This requisition has already been issued.</span> A duplicate voucher cannot be created. If you need another issuance, please create a new requisition.
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Store Issue Voucher Modal - for direct chemical issuance */}
      <StoreIssueVoucherModal
        open={storeIssueVoucherOpen}
        onOpenChange={setStoreIssueVoucherOpen}
        chemical={selectedChemical}
        requisition={selectedRequisition}
        onIssuanceComplete={async () => {
          console.log('[v0] Issuance complete callback triggered - waiting 1s for DB sync')
          setStoreIssueVoucherOpen(false)
          setSelectedChemical(null)
          setSelectedRequisition(null)
          
          // Wait a moment for database to sync before refreshing
          // This ensures the requisition status update is visible
          await new Promise(resolve => setTimeout(resolve, 1000))
          console.log('[v0] Refreshing requisitions after issuance completion')
          fetchRequisitions()
        }}
      />
    </div>
  )
}
