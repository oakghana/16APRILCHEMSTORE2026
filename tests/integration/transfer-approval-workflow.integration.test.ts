import { describe, expect, it } from 'vitest'
import {
  getNextApproverForTransfer,
  getRegionalTransferApprovalFlow,
  getTransferWorkflowSummary,
} from '@/utils/transfer-approval-workflow'

describe('transfer approval workflow', () => {
  it('routes regional shortage approvals from HO Executive to HO Central Stores Keeper', () => {
    const flow = getRegionalTransferApprovalFlow(false)
    const roles = flow.map((step) => step.role)

    expect(roles).toContain('Head Office Executive')
    expect(roles).toContain('Head Office Central Stores Keeper')
    expect(roles).toContain('Regional Store Keeper')
  })

  it('returns HO Central Stores Keeper as the next approver after HO approval', () => {
    const nextApprover = getNextApproverForTransfer(
      'ho_approved',
      'inter_transfer',
      'regional',
      false,
      false
    )

    expect(nextApprover).toBe('Head Office Central Stores Keeper')
    expect(getTransferWorkflowSummary('regional', false, false)).toContain('Head Office Central Stores Keeper')
  })
})
