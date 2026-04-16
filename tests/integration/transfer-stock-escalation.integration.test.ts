import { describe, expect, it } from 'vitest'
import {
  assertTransferPersistence,
  buildRegionalManagerEscalationNote,
  getRegionalChemicalStockTotal,
  isMissingColumnError,
  normalizeTransferWorkflowStatus,
  shouldAllowHeadOfficeEscalation,
} from '@/utils/transfer-stock-validation'

describe('transfer stock escalation', () => {
  it('allows regional manager escalation when no district in the region has stock', () => {
    const districtStocks = [
      { chemical_id: 1, current_stock: 0 },
      { chemical_id: 1, current_stock: 0 },
    ]

    const result = shouldAllowHeadOfficeEscalation({
      userRole: 'Regional Manager',
      chemicalId: 1,
      requestedQuantity: 5,
      sourceDistrictStock: 0,
      districtStocks,
    })

    expect(getRegionalChemicalStockTotal(districtStocks, 1)).toBe(0)
    expect(result.allowUpdate).toBe(true)
    expect(result.escalatesToHeadOffice).toBe(true)
    expect(result.reason).toBe('regional_stock_empty')
  })

  it('blocks escalation when another district in the region still has stock', () => {
    const districtStocks = [
      { chemical_id: 1, current_stock: 0 },
      { chemical_id: 1, current_stock: 12 },
    ]

    const result = shouldAllowHeadOfficeEscalation({
      userRole: 'Regional Manager',
      chemicalId: 1,
      requestedQuantity: 5,
      sourceDistrictStock: 0,
      districtStocks,
    })

    expect(result.allowUpdate).toBe(false)
    expect(result.escalatesToHeadOffice).toBe(false)
    expect(result.reason).toBe('source_stock_insufficient')
  })

  it('preserves RM remarks for the Head Office Executive handoff', () => {
    const note = buildRegionalManagerEscalationNote(
      'Regional stock is exhausted. Kindly approve central issuance.',
      'No district currently has Odimafor in stock.'
    )

    expect(note).toContain('RM Remarks to HO Executive')
    expect(note).toContain('Regional stock is exhausted')
    expect(note).toContain('No district currently has Odimafor in stock')
  })

  it('treats a pending request with RM approval attached as awaiting HO approval', () => {
    expect(normalizeTransferWorkflowStatus('pending', 42)).toBe('pending_ho_approval')
    expect(normalizeTransferWorkflowStatus('pending', null)).toBe('pending')
  })

  it('throws when a transfer mutation did not persist any row', () => {
    expect(() => assertTransferPersistence(null, 'approval')).toThrow(/not saved/i)
  })

  it('returns the updated row when persistence succeeds', () => {
    const persisted = { id: 13, status: 'pending_ho_approval' }
    expect(assertTransferPersistence(persisted, 'approval')).toEqual(persisted)
  })

  it('detects missing soft-delete columns and allows a fallback query', () => {
    expect(isMissingColumnError({ message: 'column stock_transfer_requests.deleted_at does not exist' }, 'deleted_at')).toBe(true)
    expect(isMissingColumnError({ message: 'some other error' }, 'deleted_at')).toBe(false)
  })
})
