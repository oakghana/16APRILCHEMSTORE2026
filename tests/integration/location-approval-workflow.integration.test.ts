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

  it('routes district and zonal requisitions through local or regional approval and then local issuance only', () => {
    const districtSteps = getApprovalWorkflow('district' as any, 'Operations', 'District Officer')
    const zonalSteps = getApprovalWorkflow('zonal' as any, 'Operations', 'Zonal Officer')

    expect(districtSteps.map((step) => step.role)).toEqual([
      'Requester',
      'District Officer / Zonal Officer / Regional Manager',
      'District Officer / Zonal Officer',
    ])
    expect(zonalSteps.map((step) => step.role)).toEqual([
      'Requester',
      'District Officer / Zonal Officer / Regional Manager',
      'District Officer / Zonal Officer',
    ])
    expect(districtSteps.some((step) => step.role === 'Head Office Executive')).toBe(false)
    expect(getWorkflowSummary('district' as any, 'Operations', 'District Officer')).toBe(
      'District/Zonal/Regional Approval → District/Zonal Issuance',
    )
    expect(getNextApproverRole('pending', 'district' as any)).toBe('District Officer / Zonal Officer / Regional Manager')
    expect(getNextApproverRole('regional_approved', 'district' as any)).toBe('District Officer / Zonal Officer (Issuance)')
    expect(getStatusAfterApproval('District Officer', 'District')).toBe('district_approved')
    expect(getStatusAfterApproval('Zonal Officer', 'District')).toBe('zonal_approved')
    expect(getStatusAfterApproval('Regional Manager', 'District')).toBe('regional_approved')
  })
})
