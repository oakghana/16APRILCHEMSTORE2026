import { describe, expect, it } from 'vitest'
import {
  appendTransferWorkflowMarker,
  assertTransferPersistence,
  buildRegionalManagerEscalationNote,
  getExecutiveTransferTrackingRequests,
  getHeadOfficeIssuanceRequests,
  getRegionalChemicalStockTotal,
  getTransferBackingRequisitionStatus,
  isMissingColumnError,
  mapTransferStatusForDatabase,
  isTransferRequisitionReference,
  normalizeTransferWorkflowStatus,
  pickPreferredIssueRecipient,
  shouldAllowHeadOfficeEscalation,
  stripTransferWorkflowMarkers,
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

  it('allows RM to forward the transfer to HO even when another district still has stock', () => {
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

    expect(result.allowUpdate).toBe(true)
    expect(result.escalatesToHeadOffice).toBe(true)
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
    expect(isMissingColumnError({ code: 'PGRST204', message: "Could not find the 'issued_at' column of 'stock_transfer_requests' in the schema cache" }, 'issued_at')).toBe(true)
    expect(isMissingColumnError({ message: 'some other error' }, 'deleted_at')).toBe(false)
  })

  it('maps workflow states to database-safe legacy statuses', () => {
    expect(mapTransferStatusForDatabase('pending_ho_approval')).toBe('pending')
    expect(mapTransferStatusForDatabase('ho_approved')).toBe('approved')
    expect(mapTransferStatusForDatabase('issued_to_region')).toBe('approved')
  })

  it('normalizes approved HO transfer records from legacy rows', () => {
    expect(normalizeTransferWorkflowStatus('approved', 8, 'RM Remarks to HO Executive: no stock', null, null)).toBe('ho_approved')
    expect(normalizeTransferWorkflowStatus('approved', 8, 'RM Remarks to HO Executive: no stock', 5, null)).toBe('issued_to_region')
    expect(normalizeTransferWorkflowStatus('approved', 8, 'RM Remarks to HO Executive: no stock', 5, 9)).toBe('received')
  })

  it('uses workflow markers when old issuance columns are missing', () => {
    const issuedReason = appendTransferWorkflowMarker('RM Remarks to HO Executive: no stock', 'ho-issued-to-region')
    const receivedReason = appendTransferWorkflowMarker(issuedReason, 'transfer-received')

    expect(normalizeTransferWorkflowStatus('approved', 8, issuedReason, null, null)).toBe('issued_to_region')
    expect(normalizeTransferWorkflowStatus('approved', 8, receivedReason, null, null)).toBe('received')
  })

  it('removes internal workflow markers from display text', () => {
    expect(stripTransferWorkflowMarkers('Need stock urgently [ho-issued-to-region] [voucher-saved]')).toBe('Need stock urgently')
  })

  it('prefers the destination store keeper for transfer voucher auto-population', () => {
    const staff = [
      { id: 1, full_name: 'Head Office User', role_name: 'Head Office Central Store Keeper', location_id: 10 },
      { id: 2, full_name: 'Regional Receiver', role_name: 'Regional Store Keeper', location_id: 77 },
      { id: 3, full_name: 'District Officer', role_name: 'District Officer', location_id: 77 },
    ]

    expect(pickPreferredIssueRecipient(staff, { locationId: 77 })?.id).toBe(2)
    expect(pickPreferredIssueRecipient(staff, { requestedBy: 3, locationId: 77 })?.id).toBe(3)
  })

  it('recognizes transfer voucher references that need a backing requisition', () => {
    expect(isTransferRequisitionReference(null, 'TRF-000015')).toBe(true)
    expect(isTransferRequisitionReference(12, 'REQ-000012')).toBe(false)
  })

  it('uses a production-compatible status for transfer backing requisitions', () => {
    expect(getTransferBackingRequisitionStatus()).toBe('approved')
  })

  it('returns only approved HO-tracked transfers for executive follow-up', () => {
    const requests = [
      { id: 1, status: 'pending_ho_approval' },
      { id: 2, status: 'ho_approved' },
      { id: 3, status: 'issued_to_region' },
      { id: 4, status: 'received' },
    ]

    expect(getExecutiveTransferTrackingRequests(requests)).toEqual([
      { id: 2, status: 'ho_approved' },
      { id: 3, status: 'issued_to_region' },
      { id: 4, status: 'received' },
    ])
  })

  it('returns HO issuance requests for the central stores keeper portal', () => {
    const requests = [
      { id: 1, status: 'pending_ho_approval' },
      { id: 2, status: 'ho_approved' },
      { id: 3, status: 'issued_to_region' },
    ]

    expect(getHeadOfficeIssuanceRequests(requests)).toEqual([
      { id: 2, status: 'ho_approved' },
      { id: 3, status: 'issued_to_region' },
    ])
  })
})
