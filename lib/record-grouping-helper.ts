import { createClient } from '@/lib/supabase/client'

// Types for grouped records
export interface GroupedReceiptRecord {
  batch_number: string
  item_count: number
  chemical_name: string          // first chemical (kept for compatibility)
  chemical_names: string[]       // ALL chemicals in this batch
  total_quantity: number
  supplier_name: string
  total_value: number
  receipt_date: string
  expiry_date: string
  inspection_status: string
  items: any[]
}

export interface GroupedIssuanceRecord {
  requisition_number: string
  item_count: number
  issue_date: string
  total_units: number
  requisition_items: any[]
  location_name?: string
  officer_name?: string
}

export interface GroupedMaterialReturnRecord {
  return_number: string
  item_count: number
  return_date: string
  status: string
  return_items: any[]
}

/**
 * Get unit price from chemical_receipts table for a specific chemical
 * Returns the most recent unit price
 */
export async function getChemicalUnitPriceFromReceipts(
  chemicalId: number,
  locationId?: number
): Promise<number> {
  const supabase = createClient()

  let query = supabase
    .from('chemical_receipts')
    .select('unit_price')
    .eq('chemical_id', chemicalId)
    .order('receipt_date', { ascending: false })
    .limit(1)

  if (locationId) {
    query = query.eq('location_id', locationId)
  }

  const { data, error } = await query

  if (error) {
    console.error('[v0] Error fetching unit price from receipts:', error)
    return 0
  }

  return data?.[0]?.unit_price || 0
}

/**
 * Group receipt records by batch number
 * Consolidates multiple items from the same batch into a single entry
 */
export async function groupReceiptsByBatch(
  receipts: any[]
): Promise<GroupedReceiptRecord[]> {
  const normalizeInspectionStatus = (status?: string | null): string => {
    const s = String(status || '').trim().toLowerCase()
    if (!s) return ''
    if (s === 'approved' || s === 'completed') return 'completed'
    if (s === 'rejected') return 'rejected'
    return 'pending'
  }

  const statusPriority = (status?: string | null): number => {
    const s = normalizeInspectionStatus(status)
    if (s === 'rejected') return 3
    if (s === 'completed') return 2
    if (s === 'pending') return 1
    return 0
  }

  const mergeStatus = (current?: string | null, candidate?: string | null): string => {
    return statusPriority(candidate) > statusPriority(current)
      ? normalizeInspectionStatus(candidate)
      : normalizeInspectionStatus(current)
  }

  const supabase = createClient()

  // Build a batch->inspection-status map so receipt list reflects inspection team actions.
  const batchNumbers = Array.from(
    new Set(receipts.map((r) => r.batch_number).filter((b) => typeof b === 'string' && b.trim().length > 0))
  )

  const inspectionStatusByBatch = new Map<string, string>()
  const inspectionStatusByChemical = new Map<number, string>()
  const chemicalStatusById = new Map<number, string>()
  if (batchNumbers.length > 0) {
    const { data: inspectionBatches } = await supabase
      .from('inspection_batches')
      .select('batch_number, inspection_id')
      .in('batch_number', batchNumbers)

    const inspectionIds = Array.from(
      new Set((inspectionBatches || []).map((r: any) => r.inspection_id).filter(Boolean))
    )

    const requestStatusById = new Map<string, string>()
    if (inspectionIds.length > 0) {
      const { data: inspectionRequests } = await supabase
        .from('inspection_requests')
        .select('id, status')
        .in('id', inspectionIds)

      for (const req of inspectionRequests || []) {
        requestStatusById.set(String((req as any).id), normalizeInspectionStatus((req as any).status))
      }
    }

    for (const row of inspectionBatches || []) {
      const batch = String((row as any).batch_number || '').trim()
      const chemicalId = Number((row as any).chemical_id)
      if (!batch) continue
      const status = requestStatusById.get(String((row as any).inspection_id)) || ''
      if (!status) continue

      if (Number.isFinite(chemicalId) && chemicalId > 0) {
        const existingByChemical = inspectionStatusByChemical.get(chemicalId)
        if (existingByChemical !== 'rejected') {
          if (status === 'rejected') {
            inspectionStatusByChemical.set(chemicalId, 'rejected')
          } else if (status === 'completed' || (status === 'pending' && !existingByChemical)) {
            inspectionStatusByChemical.set(chemicalId, status)
          }
        }
      }

      const existing = inspectionStatusByBatch.get(batch)
      // Status precedence: rejected > completed > pending
      if (existing === 'rejected') continue
      if (status === 'rejected') {
        inspectionStatusByBatch.set(batch, 'rejected')
      } else if (status === 'completed' || (status === 'pending' && !existing)) {
        inspectionStatusByBatch.set(batch, status)
      }
    }
  }

  // Fallback status source for modules/users that can read chemical approval status
  // even when inspection_batches / inspection_requests are restricted by RLS.
  const chemicalIds = Array.from(
    new Set(receipts.map((r) => Number(r.chemical_id)).filter((id) => Number.isFinite(id) && id > 0))
  )
  if (chemicalIds.length > 0) {
    const { data: chemicalStatuses } = await supabase
      .from('chemical_issuance_approval_status')
      .select('chemical_id, head_office_inspection_status, can_be_issued')
      .in('chemical_id', chemicalIds)

    for (const row of chemicalStatuses || []) {
      const status = normalizeInspectionStatus(
        (row as any).head_office_inspection_status || ((row as any).can_be_issued ? 'completed' : 'pending')
      )
      if (status) {
        chemicalStatusById.set(Number((row as any).chemical_id), status)
      }
    }
  }

  const grouped = new Map<string, GroupedReceiptRecord>()

  for (const receipt of receipts) {
    const batchKey = receipt.batch_number || `batch_${receipt.id}`
    const thisChemName = receipt.chemicals?.name || receipt.chemical_name || 'Unknown'

    if (!grouped.has(batchKey)) {
      grouped.set(batchKey, {
        batch_number: receipt.batch_number || `REC-${String(receipt.id).padStart(5, '0')}`,
        item_count: 0,
        chemical_name: thisChemName,
        chemical_names: [],
        total_quantity: 0,
        supplier_name: receipt.suppliers?.name || receipt.supplier_name || 'Unknown Supplier',
        total_value: 0,
        receipt_date: receipt.receipt_date,
        expiry_date: receipt.expiry_date,
        inspection_status: normalizeInspectionStatus(receipt.inspection_status),
        items: [],
      })
    }

    const group = grouped.get(batchKey)!
    const quantity = Number(receipt.number_of_units ?? receipt.total_volume ?? receipt.total_weight ?? 0)
    group.item_count += 1
    group.total_quantity += quantity
    group.total_value += (receipt.unit_price || 0) * quantity
    // Add each chemical name to the list (avoid duplicates)
    if (!group.chemical_names.includes(thisChemName)) {
      group.chemical_names.push(thisChemName)
    }

    // Prefer workflow-driven status from inspection_requests when available.
    const batchStatus = inspectionStatusByBatch.get(receipt.batch_number)
    const chemicalInspectionStatus = inspectionStatusByChemical.get(Number(receipt.chemical_id))
    const chemicalStatus = chemicalStatusById.get(Number(receipt.chemical_id))
    const receiptStatus = normalizeInspectionStatus(receipt.inspection_status)

    const candidateStatus =
      batchStatus ||
      chemicalInspectionStatus ||
      chemicalStatus ||
      receiptStatus

    group.inspection_status = mergeStatus(group.inspection_status, candidateStatus)

    group.items.push(receipt)
  }

  return Array.from(grouped.values())
}

/**
 * Group issuance records by requisition number
 * Consolidates multiple items from the same requisition into a single entry
 */
export function groupIssuancesByRequisition(
  issuances: any[]
): GroupedIssuanceRecord[] {
  const grouped = new Map<string, GroupedIssuanceRecord>()

  for (const issuance of issuances) {
    const reqKey = issuance.requisition_number || `req_${issuance.id}`

    if (!grouped.has(reqKey)) {
      grouped.set(reqKey, {
        requisition_number: issuance.requisition_number,
        item_count: 0,
        issue_date: issuance.issuance_date,
        total_units: 0,
        requisition_items: [],
        location_name: issuance.locations?.name,
        officer_name: issuance.user_profiles?.full_name,
      })
    }

    const group = grouped.get(reqKey)!
    group.item_count += 1
    group.total_units += issuance.number_of_units || 0
    group.requisition_items.push(issuance)
  }

  return Array.from(grouped.values())
}

/**
 * Group material return records by return number
 * Consolidates multiple items from the same return into a single entry
 */
export function groupMaterialReturnsByReturnNumber(
  returns: any[]
): GroupedMaterialReturnRecord[] {
  const grouped = new Map<string, GroupedMaterialReturnRecord>()

  for (const returnRecord of returns) {
    const returnKey = returnRecord.return_number || `return_${returnRecord.id}`

    if (!grouped.has(returnKey)) {
      grouped.set(returnKey, {
        return_number: returnRecord.return_number,
        item_count: 0,
        return_date: returnRecord.return_date,
        status: returnRecord.status,
        return_items: [],
      })
    }

    const group = grouped.get(returnKey)!
    group.item_count += 1
    group.return_items.push(returnRecord)
  }

  return Array.from(grouped.values())
}

/**
 * Format unit price for display
 */
export function formatUnitPriceDisplay(price: number): string {
  return `GH₵ ${price.toFixed(2)}`
}
