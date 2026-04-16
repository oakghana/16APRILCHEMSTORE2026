import { describe, expect, it } from 'vitest'
import { buildApprovalStockSummary } from '@/utils/approval-stock-guard'

describe('approval stock guard', () => {
  it('blocks approval when any item has zero physical stock', () => {
    const summary = buildApprovalStockSummary([
      {
        current_stock: 0,
        reserved_stock: 0,
        pending_requisitions: 0,
        pending_transfers: 0,
      },
    ])

    expect(summary.totalStock).toBe(0)
    expect(summary.hasZeroPhysicalStock).toBe(true)
    expect(summary.approvalBlocked).toBe(true)
  })

  it('allows approval only when stock remains physically available', () => {
    const summary = buildApprovalStockSummary([
      {
        current_stock: 25,
        reserved_stock: 5,
        pending_requisitions: 5,
        pending_transfers: 0,
      },
    ])

    expect(summary.totalAvailableForApproval).toBe(15)
    expect(summary.hasZeroPhysicalStock).toBe(false)
    expect(summary.approvalBlocked).toBe(false)
  })
})
