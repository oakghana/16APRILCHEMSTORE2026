export interface TransferStockSnapshot {
  chemical_id: number
  current_stock: number
}

export function assertTransferPersistence<T extends { id?: number | string }>(
  row: T | null | undefined,
  actionLabel = 'update'
): T {
  if (!row || row.id === null || row.id === undefined) {
    throw new Error(`Transfer ${actionLabel} was not saved. Please try again.`)
  }

  return row
}

export function isMissingColumnError(error: unknown, columnName: string): boolean {
  const message = String((error as { message?: string; code?: string } | null)?.message || error || '').toLowerCase()
  const code = String((error as { code?: string } | null)?.code || '').toLowerCase()
  const normalizedColumn = columnName.toLowerCase()

  return (
    (message.includes(normalizedColumn) && message.includes('does not exist')) ||
    (message.includes(normalizedColumn) && message.includes('could not find')) ||
    (message.includes(normalizedColumn) && message.includes('schema cache')) ||
    ((code === '42703' || code === 'pgrst204') && message.includes(normalizedColumn))
  )
}

export async function safeSelectWithFallback(
  supabase: any,
  table: string,
  fields: string
) {
  // fields is a comma separated list suitable for supabase-js .select()
  let currentFields = String(fields || '').split(',').map((f) => f.trim()).filter(Boolean)

  while (currentFields.length > 0) {
    try {
      const sel = currentFields.join(',')
      const res = await supabase.from(table).select(sel)
      return res
    } catch (err) {
      // detect which column caused the failure from the error message
      const msg = String((err as { message?: string } | null)?.message || err || '').toLowerCase()
      // try to find a column name mentioned in the message
      const offending = currentFields.find((col) => msg.includes(col.toLowerCase()) && msg.includes('does not exist'))
      if (!offending) {
        throw err
      }

      // remove offending column and retry
      currentFields = currentFields.filter((c) => c !== offending)
    }
  }

  // nothing left to select
  throw new Error(`All requested columns are missing for table ${table}`)
}

export function usesHeadOfficeTransferEscalation(reason?: string | null): boolean {
  const normalizedReason = String(reason || '').toLowerCase()
  return normalizedReason.includes('rm remarks to ho executive') || normalizedReason.includes('inter-transfer support')
}

export function hasTransferWorkflowMarker(reason: string | null | undefined, marker: string): boolean {
  return String(reason || '').toLowerCase().includes(`[${marker.toLowerCase()}]`)
}

export function appendTransferWorkflowMarker(reason: string | null | undefined, marker: string): string {
  const normalizedMarker = `[${marker}]`
  const baseReason = String(reason || '').trim()

  if (hasTransferWorkflowMarker(baseReason, marker)) {
    return baseReason
  }

  return baseReason ? `${baseReason}\n\n${normalizedMarker}` : normalizedMarker
}

export function stripTransferWorkflowMarkers(reason: string | null | undefined): string {
  return String(reason || '')
    .replace(/\s*\[(?:ho-issued-to-region|transfer-received|voucher-saved)\]\s*/gi, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

export interface IssueRecipientSnapshot {
  id: number | string
  full_name?: string | null
  role_name?: string | null
  location_id?: number | null
  location_name?: string | null
}

export function pickPreferredIssueRecipient<T extends IssueRecipientSnapshot>(
  staffList: T[],
  options: {
    requestedBy?: number | null
    locationId?: number | null
    officerName?: string | null
  }
): T | null {
  const requestedBy = Number(options.requestedBy || 0)
  if (requestedBy > 0) {
    const exactMatch = staffList.find((staff) => Number(staff.id) === requestedBy)
    if (exactMatch) {
      return exactMatch
    }
  }

  const normalizedOfficerName = String(options.officerName || '').trim().toLowerCase()
  if (normalizedOfficerName) {
    const nameMatch = staffList.find((staff) => String(staff.full_name || '').trim().toLowerCase() === normalizedOfficerName)
    if (nameMatch) {
      return nameMatch
    }
  }

  const destinationLocationId = Number(options.locationId || 0)
  const locationMatches = destinationLocationId > 0
    ? staffList.filter((staff) => Number(staff.location_id || 0) === destinationLocationId)
    : staffList

  const preferredScope = locationMatches.length > 0 ? locationMatches : staffList

  return preferredScope.find((staff) => /store\s*keeper/i.test(String(staff.role_name || ''))) || preferredScope[0] || null
}

export function isTransferRequisitionReference(
  requisitionId: number | string | null | undefined,
  requisitionNumber: string | null | undefined
): boolean {
  const numericId = Number(requisitionId || 0)
  const normalizedRef = String(requisitionNumber || '').trim().toUpperCase()

  return numericId <= 0 && /^TRF-\d+$/.test(normalizedRef)
}

export function getTransferBackingRequisitionStatus(): 'approved' {
  // Production databases may enforce the older requisition status constraint,
  // which accepts 'approved' but not 'ready_for_issue'.
  return 'approved'
}

export function getExecutiveTransferTrackingRequests<T extends { status?: string }>(requests: T[]): T[] {
  return requests.filter((request) => ['ho_approved', 'issued_to_region', 'received'].includes(String(request.status || '')))
}

export function getHeadOfficeIssuanceRequests<T extends { status?: string }>(requests: T[]): T[] {
  return requests.filter((request) => ['ho_approved', 'issued_to_region'].includes(String(request.status || '')))
}

export function mapTransferStatusForDatabase(status: string): string {
  switch (status) {
    case 'pending_ho_approval':
      return 'pending'
    case 'ho_approved':
    case 'issued_to_region':
    case 'received':
      return 'approved'
    default:
      return status
  }
}

export function normalizeTransferWorkflowStatus(
  status: string,
  approvedBy?: number | null,
  reason?: string | null,
  issuedBy?: number | null,
  receivedBy?: number | null
): string {
  if (receivedBy || hasTransferWorkflowMarker(reason, 'transfer-received')) {
    return 'received'
  }

  if (issuedBy || hasTransferWorkflowMarker(reason, 'ho-issued-to-region')) {
    return 'issued_to_region'
  }

  if (status === 'pending' && approvedBy) {
    return 'pending_ho_approval'
  }

  if (status === 'approved' && usesHeadOfficeTransferEscalation(reason)) {
    return 'ho_approved'
  }

  return status
}

export function buildRegionalManagerEscalationNote(
  rmRemarks: string,
  shortageReason?: string
): string {
  const trimmedRemarks = String(rmRemarks || '').trim()
  const trimmedShortage = String(shortageReason || '').trim()

  const parts = [
    trimmedRemarks,
    trimmedShortage ? `RM Remarks to HO Executive: ${trimmedShortage}` : '',
  ].filter(Boolean)

  return parts.join('\n\n')
}

export function getRegionalChemicalStockTotal(
  districtStocks: TransferStockSnapshot[],
  chemicalId: number
): number {
  return districtStocks
    .filter((stock) => stock.chemical_id === chemicalId)
    .reduce((sum, stock) => sum + (Number(stock.current_stock) || 0), 0)
}

export function shouldAllowHeadOfficeEscalation({
  userRole,
  chemicalId,
  requestedQuantity,
  sourceDistrictStock,
  districtStocks,
}: {
  userRole: string
  chemicalId: number
  requestedQuantity: number
  sourceDistrictStock: number
  districtStocks: TransferStockSnapshot[]
}) {
  const regionalStockTotal = getRegionalChemicalStockTotal(districtStocks, chemicalId)

  if (requestedQuantity <= 0) {
    return {
      allowUpdate: false,
      escalatesToHeadOffice: false,
      regionalStockTotal,
      reason: 'invalid_quantity' as const,
    }
  }

  if (sourceDistrictStock >= requestedQuantity) {
    return {
      allowUpdate: true,
      escalatesToHeadOffice: false,
      regionalStockTotal,
      reason: 'source_stock_available' as const,
    }
  }

  if (userRole === 'Regional Manager') {
    return {
      allowUpdate: true,
      escalatesToHeadOffice: true,
      regionalStockTotal,
      reason: regionalStockTotal <= 0 ? 'regional_stock_empty' as const : 'source_stock_insufficient' as const,
    }
  }

  return {
    allowUpdate: false,
    escalatesToHeadOffice: false,
    regionalStockTotal,
    reason: 'source_stock_insufficient' as const,
  }
}
