export interface ApprovalStockSnapshot {
  chemical_id?: number | null
  current_stock?: number | null
  reserved_stock?: number | null
  pending_requisitions?: number | null
  pending_transfers?: number | null
  requested_quantity?: number | null
}

export interface ApprovalStockSummary {
  totalStock: number
  totalReserved: number
  totalPending: number
  totalAvailableStock: number
  totalAvailableForApproval: number
  hasZeroPhysicalStock: boolean
  hasInsufficientAvailableStock: boolean
  approvalBlocked: boolean
  blockReason: string | null
}

export function buildApprovalStockSummary(rows: ApprovalStockSnapshot[]): ApprovalStockSummary {
  const normalizedRows = rows || []

  let totalStock = 0
  let totalReserved = 0
  let totalPending = 0
  let totalAvailableStock = 0
  let totalAvailableForApproval = 0
  let hasZeroPhysicalStock = false
  let hasInsufficientAvailableStock = false

  for (const row of normalizedRows) {
    const currentStock = Number(row.current_stock || 0)
    const reservedStock = Number(row.reserved_stock || 0)
    const pendingRequisitions = Number(row.pending_requisitions || 0)
    const pendingTransfers = Number(row.pending_transfers || 0)
    const requestedQuantity = Number(row.requested_quantity || 0)

    const availableStock = Math.max(0, currentStock - reservedStock)
    const availableForApproval = Math.max(0, availableStock - pendingRequisitions - pendingTransfers)

    totalStock += currentStock
    totalReserved += reservedStock
    totalPending += pendingRequisitions + pendingTransfers
    totalAvailableStock += availableStock
    totalAvailableForApproval += availableForApproval

    if (currentStock <= 0) {
      hasZeroPhysicalStock = true
    }

    if (requestedQuantity > 0 && availableForApproval < requestedQuantity) {
      hasInsufficientAvailableStock = true
    }
  }

  const approvalBlocked = hasZeroPhysicalStock || totalAvailableForApproval <= 0 || hasInsufficientAvailableStock

  let blockReason: string | null = null
  if (hasZeroPhysicalStock) {
    blockReason = 'Approval blocked: physical stock is 0 for one or more requested chemicals.'
  } else if (hasInsufficientAvailableStock) {
    blockReason = 'Approval blocked: available stock is lower than the requested quantity.'
  } else if (totalAvailableForApproval <= 0) {
    blockReason = 'Approval blocked: no stock is currently available for approval.'
  }

  return {
    totalStock,
    totalReserved,
    totalPending,
    totalAvailableStock,
    totalAvailableForApproval,
    hasZeroPhysicalStock,
    hasInsufficientAvailableStock,
    approvalBlocked,
    blockReason,
  }
}
