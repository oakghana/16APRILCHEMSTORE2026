import {
  getApprovalWorkflow,
  getNextApproverRole,
  getStatusAfterApproval,
  getWorkflowSummary,
} from '@/utils/location-approval-workflow'
import { describe, expect, it } from 'vitest'

describe('location approval workflow mappings', () => {
  it('keeps the full HO approval chain for non-accounts staff', () => {
    const steps = getApprovalWorkflow('HO', 'Procurement', 'Head Office Staff')

    expect(steps.map((step) => step.role)).toEqual([
      'Requester',
      'Head Office Head of Department',
      'Head Office Executive',
      'Head Office Account Head',
      'Head Office Central Stores Keeper',
    ])
    expect(getWorkflowSummary('HO', 'Procurement', 'Head Office Staff')).toBe(
      'HO HOD → HO Executive → HO Account Head → HO Central SK',
    )
  })

  it('skips HOD for accounts and storekeeper HO submissions', () => {
    const accountsSteps = getApprovalWorkflow('HO', 'Accounts', 'Head Office Staff')
    const keeperSteps = getApprovalWorkflow('HO', 'Stores', 'Head Office Central Stores Keeper')

    expect(accountsSteps.map((step) => step.role)).toEqual([
      'Requester',
      'Head Office Executive',
      'Head Office Account Head',
      'Head Office Central Stores Keeper',
    ])
    expect(keeperSteps.map((step) => step.role)).toEqual([
      'Requester',
      'Head Office Executive',
      'Head Office Account Head',
      'Head Office Central Stores Keeper',
    ])
  })

  it('normalizes regional locations and routes them through RM then RSK only', () => {
    const steps = getApprovalWorkflow('regional' as any, 'Operations', 'Regional Staff')

    expect(steps.map((step) => step.role)).toEqual([
      'Requester',
      'Regional Manager',
      'Regional Store Keeper',
    ])
    expect(getNextApproverRole('pending', 'regional' as any)).toBe('Regional Manager')
    expect(getNextApproverRole('regional_approved', 'regional' as any)).toBe('Regional Store Keeper')
  })

  it('keeps district and zonal requisitions as fast-track issuance flows', () => {
    const steps = getApprovalWorkflow('district' as any, 'Operations', 'District Officer')

    expect(steps.map((step) => step.role)).toEqual([
      'Requester',
      'District Officer / Zonal Officer',
      'District Officer',
    ])
    expect(steps.some((step) => step.role === 'Head Office Executive')).toBe(false)
    expect(getNextApproverRole('pending', 'district' as any)).toBe('District Officer / Zonal Officer')
    expect(getStatusAfterApproval('District Officer', 'District')).toBe('issued')
    expect(getStatusAfterApproval('Zonal Officer', 'District')).toBe('issued')
  })
})
