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

export function normalizeTransferWorkflowStatus(
  status: string,
  approvedBy?: number | null
): string {
  if (status === 'pending' && approvedBy) {
    return 'pending_ho_approval'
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

  if (userRole === 'Regional Manager' && regionalStockTotal <= 0) {
    return {
      allowUpdate: true,
      escalatesToHeadOffice: true,
      regionalStockTotal,
      reason: 'regional_stock_empty' as const,
    }
  }

  return {
    allowUpdate: false,
    escalatesToHeadOffice: false,
    regionalStockTotal,
    reason: 'source_stock_insufficient' as const,
  }
}
