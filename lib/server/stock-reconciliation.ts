type SupabaseLike = {
  from: (table: string) => any
}

const deductedIssuanceStatuses = new Set([
  'issued',
  'confirmed',
  'completed',
  'partially_used',
  'partially-used',
  'used',
  'active',
])

const nonDeductedIssuanceStatuses = new Set([
  'pending',
  'awaiting_confirmation',
  'awaiting-confirmation',
  'draft',
  'requested',
  'cancelled',
  'canceled',
  'rejected',
  'void',
])

function round3(value: number) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000
}

function getReceiptQuantity(row: any) {
  const totalVolume = Number(row?.total_volume || 0)
  const totalWeight = Number(row?.total_weight || 0)
  const numberOfUnits = Number(row?.number_of_units || 0)

  if (Number.isFinite(totalVolume) && totalVolume > 0) return totalVolume
  if (Number.isFinite(totalWeight) && totalWeight > 0) return totalWeight
  return Number.isFinite(numberOfUnits) ? numberOfUnits : 0
}

function normalizeStatus(status: unknown) {
  return String(status || '').trim().toLowerCase()
}

function staffIssuanceImpactsStock(row: any, voucherStockDeductedByNumber: Map<string, boolean>) {
  const voucherNumber = String(row?.siv_number || '').trim()
  if (voucherNumber && voucherStockDeductedByNumber.has(voucherNumber)) {
    return Boolean(voucherStockDeductedByNumber.get(voucherNumber))
  }

  const status = normalizeStatus(row?.status)
  if (nonDeductedIssuanceStatuses.has(status)) return false
  if (deductedIssuanceStatuses.has(status)) return true

  return Number(row?.quantity_issued || 0) > 0
}

export async function reconcileChemicalStockForLocation(
  supabase: SupabaseLike,
  locationId: number,
  chemicalId: number,
  options?: { timestamp?: string }
) {
  if (!locationId || !chemicalId) {
    throw new Error('locationId and chemicalId are required for stock reconciliation')
  }

  const timestamp = options?.timestamp || new Date().toISOString()

  const [
    receiptsRes,
    issuancesRes,
    staffIssuancesRes,
    vouchersRes,
    stockRes,
  ] = await Promise.all([
    supabase
      .from('chemical_receipts')
      .select('chemical_id, number_of_units, total_volume, total_weight, is_deactivated')
      .eq('location_id', locationId)
      .eq('chemical_id', chemicalId)
      .neq('is_deactivated', true),
    supabase
      .from('chemical_issuances')
      .select('chemical_id, number_of_units, from_location_id, to_location_id, confirmed, authorization_status, is_deactivated')
      .or(`from_location_id.eq.${locationId},to_location_id.eq.${locationId}`)
      .eq('chemical_id', chemicalId)
      .neq('is_deactivated', true),
    supabase
      .from('staff_issuances')
      .select('chemical_id, quantity_issued, from_location_id, siv_number, status, is_deactivated')
      .eq('from_location_id', locationId)
      .eq('chemical_id', chemicalId)
      .neq('is_deactivated', true),
    supabase
      .from('store_issue_vouchers_new')
      .select('voucher_number, stock_deducted, location_id')
      .eq('location_id', locationId),
    supabase
      .from('chemical_stock')
      .select('id, current_stock, reserved_stock, minimum_stock, maximum_stock')
      .eq('location_id', locationId)
      .eq('chemical_id', chemicalId)
      .order('id', { ascending: true }),
  ])

  if (receiptsRes.error) throw new Error(receiptsRes.error.message)
  if (issuancesRes.error) throw new Error(issuancesRes.error.message)
  if (staffIssuancesRes.error) throw new Error(staffIssuancesRes.error.message)
  if (vouchersRes.error) throw new Error(vouchersRes.error.message)
  if (stockRes.error) throw new Error(stockRes.error.message)

  const voucherStockDeductedByNumber = new Map<string, boolean>()
  for (const voucher of vouchersRes.data || []) {
    const key = String((voucher as any).voucher_number || '').trim()
    if (!key) continue
    voucherStockDeductedByNumber.set(key, Boolean((voucher as any).stock_deducted))
  }

  const receiptsTotal = round3((receiptsRes.data || []).reduce((sum: number, row: any) => sum + getReceiptQuantity(row), 0))

  let incomingTransfers = 0
  let outgoingTransfers = 0
  for (const row of issuancesRes.data || []) {
    const qty = Number((row as any).number_of_units || 0)
    const fromLocationId = Number((row as any).from_location_id || 0)
    const toLocationId = Number((row as any).to_location_id || 0)
    const confirmed = Boolean((row as any).confirmed)
    const authorizationStatus = normalizeStatus((row as any).authorization_status)
    const impactsStock = confirmed || authorizationStatus === 'approved' || authorizationStatus === 'authorized' || authorizationStatus === 'completed'

    if (fromLocationId === locationId) {
      outgoingTransfers += qty
    }

    if (toLocationId === locationId && impactsStock) {
      incomingTransfers += qty
    }
  }

  const staffIssued = round3((staffIssuancesRes.data || []).reduce((sum: number, row: any) => {
    if (!staffIssuanceImpactsStock(row, voucherStockDeductedByNumber)) return sum
    return sum + Number((row as any).quantity_issued || 0)
  }, 0))

  const expected = round3(Math.max(0, receiptsTotal + incomingTransfers - outgoingTransfers - staffIssued))
  const stockRows = stockRes.data || []
  const primaryStockRow = stockRows[0]

  if (primaryStockRow?.id) {
    const { error: updateError } = await supabase
      .from('chemical_stock')
      .update({
        current_stock: expected,
        last_updated: timestamp,
      })
      .eq('id', primaryStockRow.id)

    if (updateError) throw new Error(updateError.message)

    const duplicateIds = stockRows.slice(1).map((row: any) => row.id).filter(Boolean)
    if (duplicateIds.length > 0) {
      const { error: duplicateUpdateError } = await supabase
        .from('chemical_stock')
        .update({
          current_stock: 0,
          reserved_stock: 0,
          last_updated: timestamp,
        })
        .in('id', duplicateIds)

      if (duplicateUpdateError) throw new Error(duplicateUpdateError.message)
    }
  } else if (expected > 0) {
    const { error: insertError } = await supabase
      .from('chemical_stock')
      .insert({
        chemical_id: chemicalId,
        location_id: locationId,
        current_stock: expected,
        reserved_stock: 0,
        minimum_stock: 0,
        maximum_stock: 0,
        last_updated: timestamp,
      })

    if (insertError) throw new Error(insertError.message)
  }

  return {
    expected,
    receiptsTotal,
    incomingTransfers: round3(incomingTransfers),
    outgoingTransfers: round3(outgoingTransfers),
    staffIssued,
  }
}