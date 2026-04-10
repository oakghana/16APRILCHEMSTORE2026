import {
  formatDocumentNumber,
  formatTemporaryDocumentNumber,
  resolveDocumentNumbers,
  runWithConcurrentSaveGuard,
} from '@/lib/document-identifiers'
import { describe, expect, it } from 'vitest'

describe('document identifier generation', () => {
  it('formats REQ/SIV/SRV/BAT using the shared QCC pattern', () => {
    expect(formatDocumentNumber('REQ', 7)).toBe('QCC-REQ-00007')
    expect(formatDocumentNumber('SIV', 42)).toBe('QCC-SIV-00042')
    expect(formatDocumentNumber('SRV', 105)).toBe('QCC-SRV-00105')
    expect(formatDocumentNumber('BAT', 9999)).toBe('QCC-BAT-09999')
  })

  it('creates temporary identifiers with TMP prefixes', () => {
    const req = formatTemporaryDocumentNumber('REQ', 1710000000000, () => 0.1234)
    const siv = formatTemporaryDocumentNumber('SIV', 1710000000001, () => 0.5678)
    const srv = formatTemporaryDocumentNumber('SRV', 1710000000002, () => 0.9)
    const bat = formatTemporaryDocumentNumber('BAT', 1710000000003, () => 0.0001)

    expect(req).toBe('TMP-REQ-1710000000000-1234')
    expect(siv).toBe('TMP-SIV-1710000000001-5678')
    expect(srv).toBe('TMP-SRV-1710000000002-9000')
    expect(bat).toBe('TMP-BAT-1710000000003-1')
  })

  it('resolves document identifiers from mixed payload field names for PDF sync', () => {
    const resolved = resolveDocumentNumbers({
      requisitionNumber: 'QCC-REQ-00077',
      voucher_number: 'QCC-SIV-00401',
      receiptNumber: 'QCC-SRV-00412',
      batch_number: 'QCC-BAT-00412',
    })

    expect(resolved.requisitionNumber).toBe('QCC-REQ-00077')
    expect(resolved.sivNumber).toBe('QCC-SIV-00401')
    expect(resolved.srvNumber).toBe('QCC-SRV-00412')
    expect(resolved.batchNumber).toBe('QCC-BAT-00412')
  })
})

describe('concurrent save duplicate prevention', () => {
  it('deduplicates in-flight saves with the same idempotency key', async () => {
    const inFlight = new Map<string, Promise<string>>()
    let executionCount = 0

    const operation = () =>
      runWithConcurrentSaveGuard(inFlight, 'REQ:location-7:user-3', async () => {
        executionCount += 1
        await new Promise((resolve) => setTimeout(resolve, 10))
        return formatDocumentNumber('REQ', 500)
      })

    const results = await Promise.all(
      Array.from({ length: 8 }).map(() => operation()),
    )

    expect(executionCount).toBe(1)
    expect(new Set(results).size).toBe(1)
    expect(results[0]).toBe('QCC-REQ-00500')
    expect(inFlight.size).toBe(0)
  })

  it('allows separate saves when idempotency keys differ', async () => {
    const inFlight = new Map<string, Promise<string>>()
    let executionCount = 0

    const first = runWithConcurrentSaveGuard(inFlight, 'SIV:req-1', async () => {
      executionCount += 1
      return formatDocumentNumber('SIV', 1)
    })

    const second = runWithConcurrentSaveGuard(inFlight, 'SIV:req-2', async () => {
      executionCount += 1
      return formatDocumentNumber('SIV', 2)
    })

    const [r1, r2] = await Promise.all([first, second])

    expect(executionCount).toBe(2)
    expect(r1).toBe('QCC-SIV-00001')
    expect(r2).toBe('QCC-SIV-00002')
    expect(inFlight.size).toBe(0)
  })

  it('supports concurrent dedupe semantics for SRV and BAT save keys', async () => {
    const inFlight = new Map<string, Promise<string>>()
    let executionCount = 0

    const srvOp = () =>
      runWithConcurrentSaveGuard(inFlight, 'SRV:supplier-11:location-4', async () => {
        executionCount += 1
        await new Promise((resolve) => setTimeout(resolve, 8))
        return formatDocumentNumber('SRV', 412)
      })

    const batOp = () =>
      runWithConcurrentSaveGuard(inFlight, 'BAT:supplier-11:location-4', async () => {
        executionCount += 1
        await new Promise((resolve) => setTimeout(resolve, 8))
        return formatDocumentNumber('BAT', 412)
      })

    const [srv1, srv2, bat1, bat2] = await Promise.all([srvOp(), srvOp(), batOp(), batOp()])

    expect(executionCount).toBe(2)
    expect(srv1).toBe('QCC-SRV-00412')
    expect(srv2).toBe('QCC-SRV-00412')
    expect(bat1).toBe('QCC-BAT-00412')
    expect(bat2).toBe('QCC-BAT-00412')
    expect(inFlight.size).toBe(0)
  })
})
