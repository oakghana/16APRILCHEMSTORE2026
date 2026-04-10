type DocumentKind = 'REQ' | 'SIV' | 'SRV' | 'BAT'

const DEFAULT_PAD = 5

export function formatDocumentNumber(kind: DocumentKind, sequence: number, pad = DEFAULT_PAD): string {
  const normalized = Number.isFinite(sequence) ? Math.max(0, Math.trunc(sequence)) : 0
  return `QCC-${kind}-${String(normalized).padStart(pad, '0')}`
}

export function formatTemporaryDocumentNumber(
  kind: DocumentKind,
  now = Date.now(),
  randomSource: () => number = Math.random,
): string {
  const randomChunk = Math.floor(randomSource() * 10000)
  return `TMP-${kind}-${now}-${randomChunk}`
}

export function resolveDocumentNumbers(data: Record<string, any>) {
  const requisitionNumber =
    data.requisition_number || data.requisitionNumber || data.req_number || data.requisition_no || ''

  const sivNumber = data.voucher_number || data.voucherNumber || data.siv_number || data.serial_number || ''

  const srvNumber =
    data.receipt_number ||
    data.receiptNumber ||
    data.voucher_number ||
    data.voucherNumber ||
    data.srv_number ||
    ''

  const batchNumber = data.batch_number || data.batchNumber || ''

  return {
    requisitionNumber: String(requisitionNumber || ''),
    sivNumber: String(sivNumber || ''),
    srvNumber: String(srvNumber || ''),
    batchNumber: String(batchNumber || ''),
  }
}

export async function runWithConcurrentSaveGuard<T>(
  inFlightMap: Map<string, Promise<T>>,
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  const existing = inFlightMap.get(key)
  if (existing) {
    return existing
  }

  const next = operation()
  inFlightMap.set(key, next)

  try {
    return await next
  } finally {
    if (inFlightMap.get(key) === next) {
      inFlightMap.delete(key)
    }
  }
}