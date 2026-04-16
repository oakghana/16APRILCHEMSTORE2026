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
    (code === '42703' && message.includes(normalizedColumn))
  )
}

export function usesHeadOfficeTransferEscalation(reason?: string | null): boolean {
  const normalizedReason = String(reason || '').toLowerCase()
  return normalizedReason.includes('rm remarks to ho executive') || normalizedReason.includes('inter-transfer support')
}

export function getExecutiveTransferTrackingRequests<T extends { status?: string }>(requests: T[]): T[] {
  return requests.filter((request) => ['ho_approved', 'issued_to_region', 'received'].includes(String(request.status || '')))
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
  if (receivedBy) {
    return 'received'
  }

  if (issuedBy) {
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
