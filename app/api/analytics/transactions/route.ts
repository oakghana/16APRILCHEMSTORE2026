import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

export async function GET(req: NextRequest) {
  try {
    const ensureBatchNumber = (...values: Array<string | null | undefined>): string => {
      for (const value of values) {
        const text = String(value || '').trim()
        if (text) return text.toUpperCase()
      }
      return 'BATCH-UNTRACKED'
    }

    const extractBatch = (...values: Array<string | null | undefined>): string | null => {
      for (const value of values) {
        const text = String(value || '').trim()
        if (!text) continue

        const labeled = text.match(/batch\s*:\s*([a-z0-9\-_/]+)/i)
        if (labeled?.[1]) return labeled[1].trim().toUpperCase()

        const direct = text.match(/\b([A-Z]{2,5}-BAT-[0-9]{3,})\b/i)
        if (direct?.[1]) return direct[1].trim().toUpperCase()
      }
      return null
    }

    const { searchParams } = new URL(req.url)
    const days = parseInt(searchParams.get('days') || '30')
    const location = searchParams.get('location')
    const userId = searchParams.get('userId')
    const chemicalFilter = searchParams.get('chemical')

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)
    const startDateStr = startDate.toISOString().split('T')[0]

    // ── Role-based location scoping ──────────────────────────────────────────
    let allowedLocationIds: number[] | null = null // null = all locations (admin/HO)

    if (userId) {
      const { data: user } = await supabase
        .from('qcc_users')
        .select('id, role_id, location_id, region_id, user_roles(name)')
        .eq('id', parseInt(userId))
        .single()

      if (user) {
        const roleName: string = (user.user_roles as any)?.name?.toLowerCase() || ''

        if (roleName.includes('regional')) {
          // Regional roles: only see their region's locations
          let resolvedRegionId = user.region_id || null
          if (!resolvedRegionId && user.location_id) {
            const { data: userLocation } = await supabase
              .from('qcc_locations')
              .select('region_id')
              .eq('id', user.location_id)
              .single()
            resolvedRegionId = (userLocation as any)?.region_id || null
          }

          const { data: regionLocs } = await supabase
            .from('qcc_locations')
            .select('id')
            .eq('region_id', resolvedRegionId || user.location_id)

          allowedLocationIds = regionLocs?.map((l: any) => l.id) || [user.location_id]
        } else if (
          roleName.includes('district') ||
          roleName.includes('zonal') ||
          roleName.includes('field')
        ) {
          // District/zonal: only their own location
          allowedLocationIds = [user.location_id]
        }
        // Head office / admin / executive → allowedLocationIds stays null (see all)
      }
    }

    // ── Query 1: Chemical Receipts ────────────────────────────────────────────
    let receiptsQuery = supabase
      .from('chemical_receipts')
      .select(`
        id, receipt_date, chemical_id, batch_number,
        number_of_units, unit_price, total_cost, siv_number, expiry_date,
        location_id, supplier_id, received_by,
        chemicals(id, name, measurement_unit),
        suppliers(id, name)
      `)
      .gte('receipt_date', startDateStr)
      .eq('is_deactivated', false)
      .order('receipt_date', { ascending: false })

    if (location) receiptsQuery = receiptsQuery.eq('location_id', parseInt(location))
    else if (allowedLocationIds) receiptsQuery = receiptsQuery.in('location_id', allowedLocationIds)
    if (chemicalFilter) receiptsQuery = receiptsQuery.eq('chemical_id', parseInt(chemicalFilter))

    // ── Query 2: Store Issue Vouchers (allocations / SIVs) ───────────────────
    let vouchersQuery = supabase
      .from('store_issue_vouchers_new')
      .select(`
        id, voucher_number, issued_at, issue_to, station,
        department, location_id, total_amount_ghc,
        issued_by, requisition_id, stock_deducted,
        issuer:qcc_users!store_issue_vouchers_new_issued_by_fkey(id, full_name)
      `)
      .gte('issued_at', startDateStr)
      .order('issued_at', { ascending: false })

    if (location) vouchersQuery = vouchersQuery.eq('location_id', parseInt(location))
    else if (allowedLocationIds) vouchersQuery = vouchersQuery.in('location_id', allowedLocationIds)

    // ── Query 3: Staff Issuances (detailed line items with chemicals) ─────────
    let staffIssuancesQuery = supabase
      .from('staff_issuances')
      .select(`
        id, issue_date, siv_number, chemical_id,
        quantity_issued, quantity_remaining, measurement_unit,
        rate, amount_ghs, from_location_id, issue_to_station,
        issued_to_staff_id, issued_by_user_id, status,
        chemicals(id, name)
      `)
      .gte('issue_date', startDateStr)
      .eq('is_deactivated', false)
      .order('issue_date', { ascending: false })

    if (location) staffIssuancesQuery = staffIssuancesQuery.eq('from_location_id', parseInt(location))
    else if (allowedLocationIds) staffIssuancesQuery = staffIssuancesQuery.in('from_location_id', allowedLocationIds)
    if (chemicalFilter) staffIssuancesQuery = staffIssuancesQuery.eq('chemical_id', parseInt(chemicalFilter))

    // ── Query 3b: Legacy/primary issuances from chemical_issuances ───────────
    let legacyIssuancesQuery = supabase
      .from('chemical_issuances')
      .select(`
        id, issuance_date, waybill_number, requisition_number,
        chemical_id, number_of_units, unit_type, unit_price, total_cost,
        from_location_id, to_location_id, issued_by, issued_to,
        confirmed, authorization_status, purpose, notes,
        chemicals(id, name, measurement_unit)
      `)
      .gte('issuance_date', startDateStr)
      .eq('is_deactivated', false)
      .order('issuance_date', { ascending: false })

    if (location) {
      const locationId = parseInt(location)
      legacyIssuancesQuery = legacyIssuancesQuery.or(`from_location_id.eq.${locationId},to_location_id.eq.${locationId}`)
    } else if (allowedLocationIds && allowedLocationIds.length > 0) {
      const ids = allowedLocationIds.join(',')
      legacyIssuancesQuery = legacyIssuancesQuery.or(`from_location_id.in.(${ids}),to_location_id.in.(${ids})`)
    }
    if (chemicalFilter) legacyIssuancesQuery = legacyIssuancesQuery.eq('chemical_id', parseInt(chemicalFilter))

    // ── Query 4: Current Stock Levels ─────────────────────────────────────────
    let stockQuery = supabase
      .from('chemical_stock')
      .select(`
        id, chemical_id, location_id, current_stock,
        reserved_stock, minimum_stock, maximum_stock, last_updated,
        chemicals(id, name, measurement_unit)
      `)
      .order('current_stock', { ascending: false })

    if (location) stockQuery = stockQuery.eq('location_id', parseInt(location))
    else if (allowedLocationIds) stockQuery = stockQuery.in('location_id', allowedLocationIds)

    // ── Query 5: All accessible locations ─────────────────────────────────────
    let locationsQuery = supabase
      .from('qcc_locations')
      .select('id, name, type')
      .eq('active', true)
      .order('name')

    if (allowedLocationIds) locationsQuery = locationsQuery.in('id', allowedLocationIds)

    // ── Query 6: All chemicals ─────────────────────────────────────────────────
    const chemicalsQuery = supabase
      .from('chemicals')
      .select('id, name, measurement_unit')
      .eq('is_deactivated', false)
      .order('name')

    // ── Query 7: Legacy locations table (for receipt FK fallback) ─────────────
    const legacyLocationsQuery = supabase
      .from('locations')
      .select('id, name')
      .eq('active', true)

    const [
      { data: receipts, error: receiptsError },
      { data: vouchers, error: vouchersError },
      { data: staffIssuances, error: staffIssuancesError },
      { data: legacyIssuances, error: legacyIssuancesError },
      { data: stockLevels, error: stockError },
      { data: allLocations },
      { data: allChemicals },
      { data: legacyLocations },
    ] = await Promise.all([
      receiptsQuery,
      vouchersQuery,
      staffIssuancesQuery,
      legacyIssuancesQuery,
      stockQuery,
      locationsQuery,
      chemicalsQuery,
      legacyLocationsQuery,
    ])

    const issuanceActorIds = Array.from(new Set((staffIssuances || []).flatMap((row: any) => [Number(row.issued_by_user_id || 0), Number(row.issued_to_staff_id || 0)]).filter(Boolean)))
    const legacyIssuanceActorIds = Array.from(new Set((legacyIssuances || []).flatMap((row: any) => [Number(row.issued_by || 0), Number(row.issued_to || 0)]).filter(Boolean)))
    const receiptActorIds = Array.from(new Set((receipts || []).map((row: any) => Number(row.received_by || 0)).filter(Boolean)))
    const voucherActorIds = Array.from(new Set((vouchers || []).map((row: any) => Number(row.issued_by || 0)).filter(Boolean)))
    const requisitionIds = Array.from(new Set((vouchers || []).map((row: any) => Number(row.requisition_id || 0)).filter(Boolean)))

    const actorIds = Array.from(new Set([...issuanceActorIds, ...legacyIssuanceActorIds, ...receiptActorIds, ...voucherActorIds]))

    const actorNameById = new Map<number, string>()
    if (actorIds.length > 0) {
      const { data: actorRows } = await supabase
        .from('qcc_users')
        .select('id, full_name, email')
        .in('id', actorIds)

      for (const row of actorRows || []) {
        const id = Number((row as any).id || 0)
        if (!id) continue
        actorNameById.set(id, String((row as any).full_name || (row as any).email || `User #${id}`))
      }
    }

    const requisitionById = new Map<number, any>()
    if (requisitionIds.length > 0) {
      const { data: requisitions } = await supabase
        .from('chemical_requisitions')
        .select(`
          id,
          requisition_number,
          officer_name,
          requested_by,
          department,
          requisition_items(
            chemical_id,
            quantity_figures,
            chemical:chemicals(id, name, measurement_unit)
          )
        `)
        .in('id', requisitionIds)

      for (const req of requisitions || []) {
        requisitionById.set(Number((req as any).id || 0), req)
      }
    }

    if (receiptsError) console.error('[analytics] Receipts error:', receiptsError.message)
    if (vouchersError) console.error('[analytics] Vouchers error:', vouchersError.message)
    if (staffIssuancesError) console.error('[analytics] Staff issuances error:', staffIssuancesError.message)
    if (legacyIssuancesError) console.error('[analytics] Chemical issuances error:', legacyIssuancesError.message)
    if (stockError) console.error('[analytics] Stock error:', stockError.message)

    const prepRatesByChemical = new Map<number, { preparation_rate: number; rate_unit: string | null }>()
    const prepChemicalIds = Array.from(new Set((staffIssuances || []).map((row: any) => Number(row.chemical_id)).filter(Boolean)))
    if (prepChemicalIds.length > 0) {
      const { data: prepRows } = await supabase
        .from('preparation_rates')
        .select('chemical_id, preparation_rate, rate_unit, status, created_at')
        .in('chemical_id', prepChemicalIds)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })

      for (const row of prepRows || []) {
        const chemId = Number((row as any).chemical_id || 0)
        if (chemId && !prepRatesByChemical.has(chemId)) {
          prepRatesByChemical.set(chemId, {
            preparation_rate: Number((row as any).preparation_rate || 0),
            rate_unit: (row as any).rate_unit || null,
          })
        }
      }
    }

    // ── Build unified transaction list ────────────────────────────────────────
    const transactions: any[] = []

    // Build a location lookup map from both location tables
    const locNameMap = new Map<number, string>()
    // Legacy locations table (used by chemical_receipts FK)
    for (const loc of (legacyLocations || [])) {
      locNameMap.set(loc.id, loc.name)
    }
    // qcc_locations takes precedence (used by staff_issuances, vouchers, stock)
    for (const loc of (allLocations || [])) {
      locNameMap.set(loc.id, loc.name)
    }

    const scopedLocationIds = new Set<number>()
    if (location) {
      scopedLocationIds.add(parseInt(location))
    } else if (allowedLocationIds && allowedLocationIds.length > 0) {
      for (const id of allowedLocationIds) scopedLocationIds.add(Number(id))
    }
    const hasScopedLocations = scopedLocationIds.size > 0

    const normalized = (value: unknown) => String(value || '').trim().toLowerCase()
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

    const voucherStockDeductedByNumber = new Map<string, boolean>()
    for (const voucher of (vouchers || [])) {
      const key = String((voucher as any).voucher_number || '').trim()
      if (!key) continue
      voucherStockDeductedByNumber.set(key, Boolean((voucher as any).stock_deducted))
    }

    const staffIssuanceImpactsStock = (row: any): boolean => {
      const voucherNumber = String(row?.siv_number || '').trim()
      if (voucherNumber && voucherStockDeductedByNumber.has(voucherNumber)) {
        return Boolean(voucherStockDeductedByNumber.get(voucherNumber))
      }

      const status = normalized(row?.status)
      if (nonDeductedIssuanceStatuses.has(status)) return false
      if (deductedIssuanceStatuses.has(status)) return true

      // Default to deducted for older rows with weak status quality.
      return Number(row?.quantity_issued || 0) > 0
    }

    const legacyIssuanceImpactsStock = (row: any): boolean => {
      if (Boolean(row?.confirmed)) return true
      const auth = normalized(row?.authorization_status)
      if (auth === 'approved' || auth === 'authorized' || auth === 'completed') return true
      if (auth === 'rejected' || auth === 'cancelled' || auth === 'void') return false
      return false
    }

    for (const r of (receipts || [])) {
      const locName = locNameMap.get(r.location_id) || `Location #${r.location_id}`
      transactions.push({
        id: `receipt-${r.id}`,
        type: 'RECEIPT',
        date: r.receipt_date,
        chemical: (r.chemicals as any)?.name || 'Unknown Chemical',
        chemicalId: r.chemical_id,
        quantity: r.number_of_units || 0,
        unit: (r.chemicals as any)?.measurement_unit || 'units',
        rate: r.unit_price || 0,
        amount: r.total_cost || 0,
        batchNumber: ensureBatchNumber(r.batch_number),
        location: locName,
        locationId: r.location_id,
        supplier: (r.suppliers as any)?.name || 'Unknown Supplier',
        sivNumber: r.siv_number,
        receivedBy: actorNameById.get(Number(r.received_by || 0)) || 'Unknown User',
        fromLocation: (r.suppliers as any)?.name || 'Supplier',
        toStation: locName,
        status: 'COMPLETED',
        description: `Received from ${(r.suppliers as any)?.name || 'supplier'} at ${locName}`,
      })
    }

    const latestReceiptMetaByIssuanceKey = new Map<string, any>()
    const latestReceiptMetaByChemical = new Map<number, any>()
    for (const r of (receipts || [])) {
      const chemId = Number(r.chemical_id || 0)
      const locId = Number(r.location_id || 0)
      const key = `${chemId}:${locId}`
      if (!latestReceiptMetaByIssuanceKey.has(key)) {
        latestReceiptMetaByIssuanceKey.set(key, {
          supplier_name: (r.suppliers as any)?.name || 'Unknown Supplier',
          expiry_date: r.expiry_date || null,
          unit_price: Number(r.unit_price || 0),
          batch_number: ensureBatchNumber(r.batch_number),
        })
      }
      if (chemId && !latestReceiptMetaByChemical.has(chemId)) {
        latestReceiptMetaByChemical.set(chemId, {
          supplier_name: (r.suppliers as any)?.name || 'Unknown Supplier',
          expiry_date: r.expiry_date || null,
          unit_price: Number(r.unit_price || 0),
          batch_number: ensureBatchNumber(r.batch_number),
        })
      }
    }

    for (const si of (staffIssuances || [])) {
      // Resolve location name from our map since we removed the FK join
      const fromLocName = locNameMap.get(si.from_location_id) || `Location #${si.from_location_id}`
      const receiptMeta =
        latestReceiptMetaByIssuanceKey.get(`${Number(si.chemical_id || 0)}:${Number(si.from_location_id || 0)}`) ||
        latestReceiptMetaByChemical.get(Number(si.chemical_id || 0)) ||
        null
      const prepMeta = prepRatesByChemical.get(Number(si.chemical_id || 0)) || null
      const unitPrice = Number(si.rate || receiptMeta?.unit_price || 0)
      const impactsStock = staffIssuanceImpactsStock(si)
      transactions.push({
        id: `issuance-${si.id}`,
        type: 'ISSUANCE',
        date: si.issue_date,
        chemical: (si.chemicals as any)?.name || 'Unknown Chemical',
        chemicalId: si.chemical_id,
        quantity: si.quantity_issued || 0,
        remaining: si.quantity_remaining || 0,
        unit: si.measurement_unit || 'units',
        rate: unitPrice,
        amount: si.amount_ghs || 0,
        supplier_name: receiptMeta?.supplier_name || 'Unknown Supplier',
        expiry_date: receiptMeta?.expiry_date || null,
        unit_price: unitPrice,
        batch_number: ensureBatchNumber(receiptMeta?.batch_number, si.requisition_number, si.siv_number),
        preparation_rate: Number(prepMeta?.preparation_rate || 0),
        rate_unit: prepMeta?.rate_unit || si.measurement_unit || 'units',
        sivNumber: si.siv_number,
        issuedBy: actorNameById.get(Number(si.issued_by_user_id || 0)) || 'Unknown User',
        recipientName: actorNameById.get(Number(si.issued_to_staff_id || 0)) || si.issue_to_station || null,
        fromLocation: fromLocName,
        fromLocationId: si.from_location_id,
        toStation: si.issue_to_station || 'Unknown Destination',
        status: si.status || 'COMPLETED',
        impactsStock,
        deductionState: impactsStock ? 'DEDUCTED' : 'PENDING',
        description: `Issued ${si.quantity_issued || 0} ${si.measurement_unit || 'units'} of ${(si.chemicals as any)?.name || 'chemical'} from ${fromLocName} to ${si.issue_to_station || 'destination'}`,
      })
    }

    for (const ci of (legacyIssuances || [])) {
      const fromLocationId = Number(ci.from_location_id || 0)
      const toLocationId = Number(ci.to_location_id || 0)
      const fromLocName = locNameMap.get(ci.from_location_id) || `Location #${ci.from_location_id}`
      const toLocName = locNameMap.get(ci.to_location_id) || `Location #${ci.to_location_id}`
      const isOutgoingFromScope = !hasScopedLocations || (fromLocationId > 0 && scopedLocationIds.has(fromLocationId))
      const isIncomingToScope = hasScopedLocations && toLocationId > 0 && scopedLocationIds.has(toLocationId)
      const receiptMeta =
        latestReceiptMetaByIssuanceKey.get(`${Number(ci.chemical_id || 0)}:${Number(ci.from_location_id || 0)}`) ||
        latestReceiptMetaByChemical.get(Number(ci.chemical_id || 0)) ||
        null
      const recipientName = actorNameById.get(Number(ci.issued_to || 0)) || toLocName
      const unitRate = Number(ci.unit_price || 0)
      const qty = Number(ci.number_of_units || 0)
      const amount = Number(ci.total_cost || qty * unitRate)
      const batchNumber = ensureBatchNumber(
        extractBatch((ci as any).notes, receiptMeta?.batch_number),
        receiptMeta?.batch_number,
        (ci as any).requisition_number,
        (ci as any).waybill_number,
      )
      const impactsStock = legacyIssuanceImpactsStock(ci)

      if (isOutgoingFromScope) {
        transactions.push({
          id: `legacy-issuance-${ci.id}`,
          type: 'ISSUANCE',
          date: ci.issuance_date,
          chemical: (ci.chemicals as any)?.name || 'Unknown Chemical',
          chemicalId: ci.chemical_id,
          quantity: qty,
          unit: ci.unit_type || (ci.chemicals as any)?.measurement_unit || 'units',
          rate: unitRate,
          amount,
          batch_number: batchNumber,
          sivNumber: ci.waybill_number || ci.requisition_number,
          issuedBy: actorNameById.get(Number(ci.issued_by || 0)) || 'Unknown User',
          recipientName,
          fromLocation: fromLocName,
          fromLocationId: ci.from_location_id,
          toStation: toLocName,
          status: ci.confirmed ? 'COMPLETED' : 'PENDING',
          impactsStock,
          deductionState: impactsStock ? 'DEDUCTED' : 'PENDING',
          description: `Issued ${qty} ${ci.unit_type || 'units'} of ${(ci.chemicals as any)?.name || 'chemical'} from ${fromLocName} to ${recipientName}`,
        })
      }

      const shouldTrackTransferReceipt = isIncomingToScope && legacyIssuanceImpactsStock(ci)

      if (shouldTrackTransferReceipt) {
        transactions.push({
          id: `transfer-receipt-${ci.id}`,
          type: 'RECEIPT',
          date: ci.issuance_date,
          chemical: (ci.chemicals as any)?.name || 'Unknown Chemical',
          chemicalId: ci.chemical_id,
          quantity: qty,
          unit: ci.unit_type || (ci.chemicals as any)?.measurement_unit || 'units',
          rate: unitRate,
          amount,
          batchNumber,
          location: toLocName,
          locationId: toLocationId,
          supplier: fromLocName,
          sivNumber: ci.waybill_number || ci.requisition_number,
          receivedBy: recipientName || toLocName,
          fromLocation: fromLocName,
          toStation: toLocName,
          status: 'COMPLETED',
          impactsStock: true,
          deductionState: 'DEDUCTED',
          description: `Received ${qty} ${ci.unit_type || 'units'} of ${(ci.chemicals as any)?.name || 'chemical'} into ${toLocName} from ${fromLocName}`,
        })
      }
    }

    // Fallback: include voucher-driven issuances that may not have staff_issuances rows.
    const issuanceSivSet = new Set(
      (staffIssuances || [])
        .map((si: any) => String(si.siv_number || '').trim())
        .filter(Boolean)
    )
    for (const ci of (legacyIssuances || [])) {
      const ref = String((ci as any).waybill_number || (ci as any).requisition_number || '').trim()
      if (ref) issuanceSivSet.add(ref)
    }

    const voucherOnlyRows = (vouchers || []).filter((v: any) => {
      const voucherNumber = String(v.voucher_number || '').trim()
      return voucherNumber && !issuanceSivSet.has(voucherNumber)
    })

    if (voucherOnlyRows.length > 0) {
      const voucherIds = voucherOnlyRows.map((v: any) => Number(v.id)).filter(Boolean)
      let voucherItems: any[] = []

      if (voucherIds.length > 0) {
        // Support schemas using siv_id first.
        const { data: itemsBySiv, error: bySivError } = await supabase
          .from('store_issue_voucher_items')
          .select('id, siv_id, voucher_id, chemical_id, qty_issued, unit, rate_ghc, amt_ghc, amt_gp, chemicals:chemical_id(id, name, measurement_unit)')
          .in('siv_id', voucherIds)

        if (!bySivError && itemsBySiv) {
          voucherItems = itemsBySiv
        } else {
          // Fallback for schemas using voucher_id instead of siv_id.
          const { data: itemsByVoucher } = await supabase
            .from('store_issue_voucher_items')
            .select('id, siv_id, voucher_id, chemical_id, qty_issued, unit, rate_ghc, amt_ghc, amt_gp, chemicals:chemical_id(id, name, measurement_unit)')
            .in('voucher_id', voucherIds)

          voucherItems = itemsByVoucher || []
        }
      }

      const itemsByVoucherId = new Map<number, any[]>()
      for (const item of voucherItems) {
        const parentId = Number((item as any).siv_id ?? (item as any).voucher_id)
        if (!parentId) continue
        if (!itemsByVoucherId.has(parentId)) itemsByVoucherId.set(parentId, [])
        itemsByVoucherId.get(parentId)!.push(item)
      }

      for (const v of voucherOnlyRows) {
        const fromLocName = locNameMap.get(v.location_id) || v.station || `Location #${v.location_id}`
        const issuedByName = (v.issuer as any)?.full_name || actorNameById.get(Number(v.issued_by || 0)) || 'Unknown User'
        const requisition = requisitionById.get(Number(v.requisition_id || 0))
        const requisitionItems = Array.isArray(requisition?.requisition_items) ? requisition.requisition_items : []
        const fallbackRecipientName =
          String(v.issue_to || '').trim() ||
          String(requisition?.officer_name || '').trim() ||
          actorNameById.get(Number(requisition?.requested_by || 0)) ||
          v.station ||
          null

        const fallbackItems = requisitionItems
          .map((item: any, index: number) => ({
            id: `req-${v.id}-${index}`,
            chemical_id: item.chemical_id,
            qty_issued: Number(item.quantity_figures || 0),
            unit: (item.chemical as any)?.measurement_unit || 'units',
            rate_ghc: 0,
            amt_ghc: 0,
            amt_gp: 0,
            chemicals: item.chemical,
          }))
          .filter((item: any) => item.chemical_id && item.qty_issued > 0)

        const vItems = (itemsByVoucherId.get(Number(v.id)) || []).length > 0
          ? (itemsByVoucherId.get(Number(v.id)) || [])
          : fallbackItems

        if (vItems.length > 0) {
          for (const item of vItems) {
            const amountWhole = Number(item.amt_ghc || 0)
            const amountFraction = Number(item.amt_gp || 0) / 100
            const amount = Number((amountWhole + amountFraction).toFixed(2)) || Number(v.total_amount_ghc || 0)
            const unitRate = Number(item.rate_ghc || 0)
            const qtyIssued = Number(item.qty_issued || 0)
            const chemicalName = (item.chemicals as any)?.name || 'Unknown Chemical'
            const measurementUnit = item.unit || (item.chemicals as any)?.measurement_unit || 'units'
            const fallbackReceiptMeta =
              latestReceiptMetaByIssuanceKey.get(`${Number(item.chemical_id || 0)}:${Number(v.location_id || 0)}`) ||
              latestReceiptMetaByChemical.get(Number(item.chemical_id || 0)) ||
              null
            const batchNumber = ensureBatchNumber(
              extractBatch((item as any).notes, fallbackReceiptMeta?.batch_number),
              fallbackReceiptMeta?.batch_number,
              requisition?.requisition_number,
              v.voucher_number,
            )
            const impactsStock = Boolean(v.stock_deducted)

            transactions.push({
              id: `voucher-item-${v.id}-${item.id}`,
              type: 'ISSUANCE',
              date: v.issued_at,
              chemical: chemicalName,
              chemicalId: item.chemical_id,
              quantity: qtyIssued,
              unit: measurementUnit,
              rate: unitRate,
              amount,
              batch_number: batchNumber,
              sivNumber: v.voucher_number,
              issuedBy: issuedByName,
              recipientName: fallbackRecipientName,
              fromLocation: fromLocName,
              fromLocationId: v.location_id,
              toStation: fallbackRecipientName || v.station || 'Unknown Destination',
              status: v.stock_deducted ? 'COMPLETED' : 'PENDING',
              impactsStock,
              deductionState: impactsStock ? 'DEDUCTED' : 'PENDING',
              description: `Issued ${qtyIssued} ${measurementUnit} of ${chemicalName} from ${fromLocName} to ${fallbackRecipientName || 'destination'} (voucher ${v.voucher_number})`,
            })
          }
        } else {
          const totalFallbackQty = requisitionItems.reduce((sum: number, item: any) => sum + Number(item.quantity_figures || 0), 0)
          const impactsStock = Boolean(v.stock_deducted)
          transactions.push({
            id: `voucher-${v.id}`,
            type: 'ISSUANCE',
            date: v.issued_at,
            chemical: 'Voucher issuance',
            chemicalId: null,
            quantity: totalFallbackQty,
            unit: 'units',
            rate: 0,
            amount: Number(v.total_amount_ghc || 0),
            batch_number: ensureBatchNumber(requisition?.requisition_number, v.voucher_number),
            sivNumber: v.voucher_number,
            issuedBy: issuedByName,
            recipientName: fallbackRecipientName,
            fromLocation: fromLocName,
            fromLocationId: v.location_id,
            toStation: fallbackRecipientName || v.station || 'Unknown Destination',
            status: v.stock_deducted ? 'COMPLETED' : 'PENDING',
            impactsStock,
            deductionState: impactsStock ? 'DEDUCTED' : 'PENDING',
            description: `Issued via voucher ${v.voucher_number} from ${fromLocName} to ${fallbackRecipientName || 'destination'}`,
          })
        }
      }
    }

    transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())


    // ── Summary Stats ─────────────────────────────────────────────────────────
    const receiptTransactions = transactions.filter((row) => row.type === 'RECEIPT')
    const totalReceived = receiptTransactions.reduce((sum, row) => sum + Number(row.quantity || 0), 0)
    const issuanceTransactions = transactions.filter((row) => row.type === 'ISSUANCE')
    const deductedIssuances = issuanceTransactions.filter((row) => row.impactsStock !== false)
    const pendingIssuances = issuanceTransactions.filter((row) => row.impactsStock === false)
    const totalIssued = deductedIssuances.reduce((sum, row) => sum + Number(row.quantity || 0), 0)
    const totalPendingIssuances = pendingIssuances.reduce((sum, row) => sum + Number(row.quantity || 0), 0)
    const currentStock = (stockLevels || []).reduce((s, st) => s + (st.current_stock || 0), 0)
    const reservedStock = (stockLevels || []).reduce((s, st) => s + (st.reserved_stock || 0), 0)

    const addToUnitMap = (map: Record<string, number>, unit: string | null | undefined, amount: number | null | undefined) => {
      const normalizedUnit = (unit || 'units').trim() || 'units'
      map[normalizedUnit] = Number((map[normalizedUnit] || 0) + Number(amount || 0))
    }

    const currentStockByUnit: Record<string, number> = {}
    const receivedByUnit: Record<string, number> = {}
    const issuedByUnit: Record<string, number> = {}
    const pendingIssuedByUnit: Record<string, number> = {}
    const effectiveStockByUnit: Record<string, number> = {}

    for (const stock of (stockLevels || [])) {
      addToUnitMap(currentStockByUnit, (stock.chemicals as any)?.measurement_unit, stock.current_stock)
    }

    for (const receipt of receiptTransactions) {
      addToUnitMap(receivedByUnit, receipt.unit, receipt.quantity)
    }

    for (const issuance of deductedIssuances) {
      addToUnitMap(issuedByUnit, issuance.unit, issuance.quantity)
    }

    for (const issuance of pendingIssuances) {
      addToUnitMap(pendingIssuedByUnit, issuance.unit, issuance.quantity)
    }

    const stockUnits = new Set<string>([
      ...Object.keys(currentStockByUnit),
      ...Object.keys(pendingIssuedByUnit),
    ])

    for (const unit of stockUnits) {
      const ledgerCurrent = Number(currentStockByUnit[unit] || 0)
      const pending = Number(pendingIssuedByUnit[unit] || 0)
      effectiveStockByUnit[unit] = Number((ledgerCurrent - pending).toFixed(3))
    }

    const mergedVoucherMap = new Map<string, any>()
    for (const v of (vouchers || [])) {
      const key = String(v.voucher_number || `SIV-${v.id}`)
      mergedVoucherMap.set(key, {
        id: v.id,
        voucherNumber: v.voucher_number,
        issuedAt: v.issued_at,
        issueTo: v.issue_to,
        station: v.station,
        department: v.department,
        locationId: v.location_id,
        locationName: locNameMap.get(v.location_id) || v.issue_to || v.station || 'Unknown',
        totalAmountGhc: Number(v.total_amount_ghc || 0),
        issuedBy: (v.issuer as any)?.full_name,
        requisitionId: v.requisition_id,
        stockDeducted: Boolean(v.stock_deducted),
      })
    }

    for (const ci of (legacyIssuances || [])) {
      const fromLocationId = Number((ci as any).from_location_id || 0)
      if (hasScopedLocations && (!fromLocationId || !scopedLocationIds.has(fromLocationId))) {
        continue
      }
      const key = String((ci as any).waybill_number || (ci as any).requisition_number || `LEG-${(ci as any).id}`).trim()
      if (!key) continue
      const existing = mergedVoucherMap.get(key)
      if (existing) {
        existing.totalAmountGhc = Number(existing.totalAmountGhc || 0) + Number((ci as any).total_cost || 0)
        existing.stockDeducted = Boolean(existing.stockDeducted || (ci as any).confirmed)
        continue
      }

      mergedVoucherMap.set(key, {
        id: `legacy-${(ci as any).id}`,
        voucherNumber: (ci as any).waybill_number || (ci as any).requisition_number || key,
        issuedAt: (ci as any).issuance_date,
        issueTo: actorNameById.get(Number((ci as any).issued_to || 0)) || locNameMap.get((ci as any).to_location_id) || 'Unknown',
        station: locNameMap.get((ci as any).to_location_id) || 'Unknown',
        department: (ci as any).purpose || '',
        locationId: (ci as any).from_location_id,
        locationName: locNameMap.get((ci as any).from_location_id) || 'Unknown',
        totalAmountGhc: Number((ci as any).total_cost || 0),
        issuedBy: actorNameById.get(Number((ci as any).issued_by || 0)) || 'Unknown User',
        requisitionId: null,
        stockDeducted: Boolean((ci as any).confirmed),
      })
    }

    const mergedVouchers = Array.from(mergedVoucherMap.values()).sort(
      (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
    )

    // Reconcile period movement per unit: opening + received - issued = closing(current)
    const openingStockByUnit: Record<string, number> = {}
    const closingStockByUnit: Record<string, number> = { ...currentStockByUnit }
    const allUnits = new Set<string>([
      ...Object.keys(currentStockByUnit),
      ...Object.keys(receivedByUnit),
      ...Object.keys(issuedByUnit),
    ])

    for (const unit of allUnits) {
      const closing = Number(closingStockByUnit[unit] || 0)
      const received = Number(receivedByUnit[unit] || 0)
      const issued = Number(issuedByUnit[unit] || 0)
      openingStockByUnit[unit] = Number((closing + issued - received).toFixed(3))
      closingStockByUnit[unit] = Number(closing.toFixed(3))
      receivedByUnit[unit] = Number(received.toFixed(3))
      issuedByUnit[unit] = Number(issued.toFixed(3))
    }

    // ── SIV Allocation Summary ────────────────────────────────────────────────
    // Group vouchers by destination for allocation chart
    const allocationsByDest: Record<string, { count: number; total_amount: number; vouchers: any[] }> = {}
    for (const v of mergedVouchers) {
      const dest = v.issueTo || v.station || v.locationName || 'Unknown'
      if (!allocationsByDest[dest]) allocationsByDest[dest] = { count: 0, total_amount: 0, vouchers: [] }
      allocationsByDest[dest].count++
      allocationsByDest[dest].total_amount += v.totalAmountGhc || 0
      allocationsByDest[dest].vouchers.push({
        id: v.id,
        voucherNumber: v.voucherNumber,
        issuedAt: v.issuedAt,
        department: v.department,
        issuedBy: v.issuedBy,
        amount: v.totalAmountGhc,
        stockDeducted: v.stockDeducted,
      })
    }

    // ── Stock by location ─────────────────────────────────────────────────────
    const latestReceiptMetaByIdKey = new Map<string, any>()
    const latestReceiptMetaByNameKey = new Map<string, any>()

    for (const r of (receipts || [])) {
      const locationName = locNameMap.get(r.location_id) || `Location #${r.location_id}`
      const receiptMeta = {
        supplier_name: (r.suppliers as any)?.name || 'Unknown Supplier',
        expiry_date: r.expiry_date || null,
        unit_price: Number(r.unit_price || 0),
        receipt_date: r.receipt_date,
        batch_number: ensureBatchNumber(r.batch_number),
      }

      const idKey = `${r.chemical_id}:${r.location_id}`
      if (!latestReceiptMetaByIdKey.has(idKey)) {
        latestReceiptMetaByIdKey.set(idKey, receiptMeta)
      }

      const nameKey = `${r.chemical_id}:${locationName}`
      if (!latestReceiptMetaByNameKey.has(nameKey)) {
        latestReceiptMetaByNameKey.set(nameKey, receiptMeta)
      }
    }

    const locationStockMap = new Map<number, any>()
    const latestBatchByChemLocFromTransactions = new Map<string, string>()
    const latestBatchByChemicalFromTransactions = new Map<number, string>()
    for (const tx of transactions) {
      const chemId = Number((tx as any).chemicalId || 0)
      const locationId = Number((tx as any).locationId || (tx as any).fromLocationId || 0)
      const txBatch = ensureBatchNumber((tx as any).batch_number, (tx as any).batchNumber)
      if (chemId && locationId && !latestBatchByChemLocFromTransactions.has(`${chemId}:${locationId}`)) {
        latestBatchByChemLocFromTransactions.set(`${chemId}:${locationId}`, txBatch)
      }
      if (chemId && !latestBatchByChemicalFromTransactions.has(chemId)) {
        latestBatchByChemicalFromTransactions.set(chemId, txBatch)
      }
    }

    for (const stock of (stockLevels || [])) {
      const locId = stock.location_id
      const locName = locNameMap.get(locId) || `Location #${locId}`
      if (!locationStockMap.has(locId)) {
        locationStockMap.set(locId, {
          location_id: locId,
          location_name: locName,
          current_stock: 0,
          reserved_stock: 0,
          chemicals: [],
        })
      }
      const loc = locationStockMap.get(locId)!
      loc.current_stock += stock.current_stock || 0
      loc.reserved_stock += stock.reserved_stock || 0

      const receiptMeta =
        latestReceiptMetaByIdKey.get(`${stock.chemical_id}:${locId}`) ||
        latestReceiptMetaByNameKey.get(`${stock.chemical_id}:${locName}`) ||
        latestReceiptMetaByChemical.get(Number(stock.chemical_id || 0)) ||
        null

      const txBatch =
        latestBatchByChemLocFromTransactions.get(`${Number(stock.chemical_id || 0)}:${Number(locId || 0)}`) ||
        latestBatchByChemicalFromTransactions.get(Number(stock.chemical_id || 0)) ||
        null

      const unitPrice = Number(receiptMeta?.unit_price || 0)
      const currentStock = Number(stock.current_stock || 0)
      loc.chemicals.push({
        chemical_id: stock.chemical_id,
        chemical_name: (stock.chemicals as any)?.name,
        unit: (stock.chemicals as any)?.measurement_unit,
        current_stock: currentStock,
        reserved_stock: Number(stock.reserved_stock || 0),
        minimum_stock: Number(stock.minimum_stock || 0),
        maximum_stock: Number(stock.maximum_stock || 0),
        supplier_name: receiptMeta?.supplier_name || '-',
        expiry_date: receiptMeta?.expiry_date || null,
        unit_price: unitPrice,
        stock_value: Number((currentStock * unitPrice).toFixed(2)),
        latest_batch_number: ensureBatchNumber(receiptMeta?.batch_number, txBatch),
      })
    }

    // ── Issuances by destination for top-destinations chart ───────────────────
    const issuancesByDestination: Record<string, number> = {}
    for (const si of (staffIssuances || [])) {
      const dest = si.issue_to_station || 'Unknown'
      issuancesByDestination[dest] = (issuancesByDestination[dest] || 0) + (si.quantity_issued || 0)
    }
    for (const ci of (legacyIssuances || [])) {
      const fromLocationId = Number((ci as any).from_location_id || 0)
      if (hasScopedLocations && (!fromLocationId || !scopedLocationIds.has(fromLocationId))) {
        continue
      }
      const dest =
        actorNameById.get(Number((ci as any).issued_to || 0)) ||
        locNameMap.get(Number((ci as any).to_location_id || 0)) ||
        'Unknown'
      issuancesByDestination[dest] = (issuancesByDestination[dest] || 0) + Number((ci as any).number_of_units || 0)
    }

    const startOfWeek = (date: Date) => {
      const d = new Date(date)
      d.setHours(0, 0, 0, 0)
      const day = d.getDay()
      const diff = day === 0 ? -6 : 1 - day
      d.setDate(d.getDate() + diff)
      return d
    }

    const formatBucket = (dateInput: string | Date, period: 'daily' | 'weekly' | 'monthly') => {
      const date = new Date(dateInput)
      if (Number.isNaN(date.getTime())) return 'Unknown'

      if (period === 'daily') {
        return date.toISOString().split('T')[0]
      }

      if (period === 'weekly') {
        const start = startOfWeek(date)
        const end = new Date(start)
        end.setDate(start.getDate() + 6)
        return `${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]}`
      }

      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    }

    const buildActivitySummary = (period: 'daily' | 'weekly' | 'monthly') => {
      const grouped = new Map<string, {
        period: string
        user: string
        receipts: number
        issuances: number
        vouchers: number
        quantityMoved: number
        amount: number
        actions: number
        lastActivity: string
      }>()

      for (const t of transactions) {
        const actor = String(t.type === 'ISSUANCE' ? (t.issuedBy || 'Unknown User') : (t.receivedBy || 'Unknown User'))
        const bucket = formatBucket(t.date, period)
        const key = `${bucket}:${actor}`
        if (!grouped.has(key)) {
          grouped.set(key, {
            period: bucket,
            user: actor,
            receipts: 0,
            issuances: 0,
            vouchers: 0,
            quantityMoved: 0,
            amount: 0,
            actions: 0,
            lastActivity: t.date,
          })
        }
        const row = grouped.get(key)!
        row.actions += 1
        row.quantityMoved += Number(t.quantity || 0)
        row.amount += Number(t.amount || 0)
        if (t.type === 'RECEIPT') row.receipts += 1
        if (t.type === 'ISSUANCE') row.issuances += 1
        if (new Date(t.date).getTime() > new Date(row.lastActivity).getTime()) {
          row.lastActivity = t.date
        }
      }

      for (const v of (vouchers || [])) {
        const actor = String((v.issuer as any)?.full_name || actorNameById.get(Number(v.issued_by || 0)) || 'Unknown User')
        const bucket = formatBucket(v.issued_at, period)
        const key = `${bucket}:${actor}`
        if (!grouped.has(key)) {
          grouped.set(key, {
            period: bucket,
            user: actor,
            receipts: 0,
            issuances: 0,
            vouchers: 0,
            quantityMoved: 0,
            amount: 0,
            actions: 0,
            lastActivity: v.issued_at,
          })
        }
        const row = grouped.get(key)!
        row.actions += 1
        row.vouchers += 1
        row.amount += Number(v.total_amount_ghc || 0)
        if (new Date(v.issued_at).getTime() > new Date(row.lastActivity).getTime()) {
          row.lastActivity = v.issued_at
        }
      }

      return Array.from(grouped.values())
        .map((row) => ({
          ...row,
          quantityMoved: Number(row.quantityMoved.toFixed(2)),
          amount: Number(row.amount.toFixed(2)),
        }))
        .sort((a, b) => {
          if (a.period === b.period) return a.user.localeCompare(b.user)
          return a.period < b.period ? 1 : -1
        })
    }

    return NextResponse.json({
      success: true,
      data: {
        transactions,
        vouchers: mergedVouchers,
        summary: {
          totalReceived,
          totalIssuances: totalIssued,
          totalPendingIssuances,
          currentStock,
          reservedStock,
          availableStock: Math.max(0, currentStock - reservedStock),
          currentStockByUnit,
          effectiveStockByUnit,
          pendingIssuedByUnit,
          openingStockByUnit,
          receivedByUnit,
          issuedByUnit,
          closingStockByUnit,
          totalVouchers: mergedVouchers.length,
          uniqueChemicals: new Set([
            ...(receipts || []).map(r => r.chemical_id),
            ...(staffIssuances || []).map(si => si.chemical_id),
            ...(legacyIssuances || []).map(ci => ci.chemical_id),
          ].filter(Boolean)).size,
          transactionCount: transactions.length,
          receiptCount: (receipts || []).length,
          issuanceCount: issuanceTransactions.length,
          deductedIssuanceCount: deductedIssuances.length,
          pendingIssuanceCount: pendingIssuances.length,
          voucherCount: mergedVouchers.length,
          dateRange: {
            from: startDateStr,
            to: new Date().toISOString().split('T')[0],
          },
        },
        locations: Array.from(locationStockMap.values()),
        allLocations: allLocations || [],
        allChemicals: allChemicals || [],
        allocationsByDest,
        issuancesByDestination,
        userActivities: {
          daily: buildActivitySummary('daily'),
          weekly: buildActivitySummary('weekly'),
          monthly: buildActivitySummary('monthly'),
        },
      },
    })
  } catch (error) {
    console.error('[analytics] Fatal error:', error)
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 })
  }
}
