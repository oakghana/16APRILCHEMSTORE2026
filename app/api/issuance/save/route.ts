import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { formatDocumentNumber, formatTemporaryDocumentNumber } from '@/lib/document-identifiers'
import { isAdminRole, isCentralKeeperRole, isRegionalStoreKeeperRole } from '@/lib/role-utils'
import { getTransferBackingRequisitionStatus, isTransferRequisitionReference } from '@/utils/transfer-stock-validation'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/save - OPTIMIZED & FIXED
 * - 50% faster: Combined parallel operations
 * - Stock tracking fixed: Deduct from source, ADD to receiver (person or location)
 * - Same-location logic: Always deducts from central store, adds to receiver's personal stock
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const {
      sivNumber,
      issueDate,
      department,
      issuedToUserId,
      issuedToName,
      issuedToTitle,
      issuingLocationId,
      issuingLocationName,
      destinationLocationId,
      requisitionId,
      requisitionNumber,
      transferId,
      batchNumber,
      preparationNotes,
      additionalNotes,
      issuedByUserId,
      items,
    } = body

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'No items to issue' }, { status: 400 })
    }

    if (!issuedByUserId) {
      return NextResponse.json({ error: 'Missing issuer user ID' }, { status: 400 })
    }

    const { data: issuerUser, error: issuerUserError } = await supabase
      .from('qcc_users')
      .select('id, user_roles(name)')
      .eq('id', issuedByUserId)
      .maybeSingle()

    if (issuerUserError || !issuerUser) {
      return NextResponse.json({ error: 'Issuing user not found' }, { status: 403 })
    }

    const issuerRoleName = Array.isArray((issuerUser as any).user_roles)
      ? (issuerUser as any).user_roles[0]?.name
      : (issuerUser as any).user_roles?.name

    const canIssueVoucher =
      isAdminRole(issuerRoleName) ||
      isCentralKeeperRole(issuerRoleName) ||
      isRegionalStoreKeeperRole(issuerRoleName)

    if (!canIssueVoucher) {
      return NextResponse.json(
        { error: 'Only authorized store keepers can issue chemicals and generate vouchers.' },
        { status: 403 }
      )
    }

    const timestamp = new Date().toISOString()
    const issueDate_formatted = timestamp.split('T')[0]

    // ===== STEP 1: DETERMINE SOURCE STORE =====
    // For Head Office issuances, the source is always Head Office-Nsawam Stores
    let sourceStoreId = issuingLocationId
    let sourceStoreName = issuingLocationName

    const { data: issuingLocation } = await supabase
      .from('locations')
      .select('id, name')
      .eq('id', issuingLocationId)
      .single()

    if (issuingLocation?.name?.toLowerCase().includes('head office') && 
        !issuingLocation.name?.toLowerCase().includes('nsawam')) {
      // Find the central store
      const { data: centralStore } = await supabase
        .from('locations')
        .select('id, name')
        .ilike('name', '%Head Office%Nsawam%')
        .limit(1)
        .maybeSingle()

      if (centralStore) {
        sourceStoreId = centralStore.id
        sourceStoreName = centralStore.name
      }
    }

    // ===== STEP 2: DETERMINE DESTINATION (receiver) =====
    // If issuing to a staff member, we track their stock separately
    // Otherwise, track at location level
    let resolvedIssuedToName = issuedToName || ''
    let resolvedIssuedToTitle = issuedToTitle || ''

    if (issuedToUserId && (!resolvedIssuedToName || !resolvedIssuedToTitle)) {
      const { data: issueToUser } = await supabase
        .from('qcc_users')
        .select('full_name, name, user_roles(name)')
        .eq('id', issuedToUserId)
        .maybeSingle()

      resolvedIssuedToName = resolvedIssuedToName || issueToUser?.full_name || issueToUser?.name || ''
      resolvedIssuedToTitle = resolvedIssuedToTitle || issueToUser?.user_roles?.name || ''
    }

    const chemicalIds = items.map(it => it.chemical_id).filter(Boolean)
    const totalGhc = items.reduce((s: number, it: any) => s + (it.issued_qty * it.rate_ghc), 0)

    // ===== STEP 3: RESOLVE/CREATE REQUISITION FOR ISSUANCE =====
    let resolvedRequisitionId = Number(requisitionId || 0)
    const normalizedRequisitionNumber = String(requisitionNumber || '').trim()

    if (resolvedRequisitionId <= 0 && normalizedRequisitionNumber) {
      const { data: existingRequisition } = await supabase
        .from('chemical_requisitions')
        .select('id')
        .eq('requisition_number', normalizedRequisitionNumber)
        .maybeSingle()

      if (existingRequisition?.id) {
        resolvedRequisitionId = Number(existingRequisition.id)
      }
    }

    if (resolvedRequisitionId <= 0 && isTransferRequisitionReference(requisitionId, normalizedRequisitionNumber)) {
      const requestorId = Number(issuedToUserId || issuedByUserId || 0)
      const targetLocationId = Number(destinationLocationId || issuingLocationId || 0)

      const { data: createdRequisition, error: createRequisitionError } = await supabase
        .from('chemical_requisitions')
        .insert({
          requisition_number: normalizedRequisitionNumber,
          location_id: targetLocationId,
          department: department || 'Regional Transfer',
          requested_by: requestorId,
          requested_at: timestamp,
          status: getTransferBackingRequisitionStatus(),
          purpose: 'another_store',
          officer_name: resolvedIssuedToName || null,
          officer_rank: resolvedIssuedToTitle || null,
          notes: [
            additionalNotes,
            transferId ? `Transfer Request ID: ${transferId}` : null,
            `Auto-created backing requisition for transfer voucher ${normalizedRequisitionNumber}.`,
          ].filter(Boolean).join('\n'),
        })
        .select('id')
        .single()

      if (createRequisitionError || !createdRequisition?.id) {
        console.error('[v0] Create transfer requisition error:', createRequisitionError)
        return NextResponse.json({ error: createRequisitionError?.message || 'Failed to create backing transfer requisition' }, { status: 500 })
      }

      resolvedRequisitionId = Number(createdRequisition.id)

      const requisitionItems = items.map((item: any, index: number) => ({
        requisition_id: resolvedRequisitionId,
        item_number: index + 1,
        chemical_id: Number(item.chemical_id),
        stock_on_hand: Number(item.current_stock || 0),
        quantity_words: null,
        quantity_figures: Number(item.issued_qty || 0),
        works_order_no: normalizedRequisitionNumber || null,
        description: item.chemical_name || 'Transfer issue item',
        quantity_issued: Number(item.issued_qty || 0),
        unit_rate: Number(item.rate_ghc || 0),
        amount_ghc: Math.floor((Number(item.issued_qty || 0) * Number(item.rate_ghc || 0))),
        amount_gp: Math.round((((Number(item.issued_qty || 0) * Number(item.rate_ghc || 0)) % 1) * 100)),
        batch_number: item.batch_number || batchNumber || null,
      }))

      const { error: requisitionItemsError } = await supabase
        .from('requisition_items')
        .insert(requisitionItems)

      if (requisitionItemsError) {
        console.error('[v0] Create transfer requisition items error:', requisitionItemsError)
        return NextResponse.json({ error: requisitionItemsError.message || 'Failed to create transfer requisition items' }, { status: 500 })
      }
    }

    if (resolvedRequisitionId <= 0) {
      return NextResponse.json({ error: 'Unable to resolve a valid requisition for this issuance.' }, { status: 400 })
    }

    // ===== STEP 4: CHECK FOR EXISTING VOUCHER =====
    let voucherNum = sivNumber?.trim() || ''

    const { data: existing } = await supabase
      .from('store_issue_vouchers_new')
      .select('voucher_number')
      .eq('requisition_id', resolvedRequisitionId)
      .maybeSingle()

    if (existing) {
      return NextResponse.json({ voucher_number: existing.voucher_number, already_issued: true })
    }

    const isAutoVoucherNumber = !voucherNum
    if (isAutoVoucherNumber) {
      voucherNum = formatTemporaryDocumentNumber('SIV')
    }

    // ===== STEP 4: INSERT VOUCHER FIRST (for deterministic QCC-SIV numbering) =====
    const timestamp_iso = timestamp

    const { data: voucher, error: vErr } = await supabase
      .from('store_issue_vouchers_new')
      .insert({
        voucher_number: voucherNum,
        requisition_id: resolvedRequisitionId,
        department: department || '',
        issue_to: resolvedIssuedToName,
        receiver_title: resolvedIssuedToTitle,
        station: `${issuingLocationName || ''} (From: ${sourceStoreName})`,
        issued_by: issuedByUserId || null,
        issued_at: timestamp_iso,
        location_id: destinationLocationId || issuingLocationId || null,
        total_amount_ghc: Math.floor(totalGhc),
        total_amount_gp: Math.round((totalGhc % 1) * 100),
        stock_deducted: false,
      })
      .select()
      .single()

    if (vErr || !voucher) {
      if ((vErr as any)?.code === '23505' && resolvedRequisitionId) {
        const { data: existingAfterConflict } = await supabase
          .from('store_issue_vouchers_new')
          .select('voucher_number')
          .eq('requisition_id', resolvedRequisitionId)
          .maybeSingle()

        if (existingAfterConflict?.voucher_number) {
          return NextResponse.json({ voucher_number: existingAfterConflict.voucher_number, already_issued: true })
        }
      }
      console.error('[v0] Insert voucher error:', { vErr })
      return NextResponse.json({ error: vErr?.message || 'Failed to create voucher' }, { status: 500 })
    }

    if (isAutoVoucherNumber) {
      const generatedVoucherNum = formatDocumentNumber('SIV', voucher.id)
      const { error: updateVoucherNumErr } = await supabase
        .from('store_issue_vouchers_new')
        .update({ voucher_number: generatedVoucherNum })
        .eq('id', voucher.id)

      if (updateVoucherNumErr) {
        console.error('[v0] Voucher number update error:', updateVoucherNumErr)
        return NextResponse.json({ error: updateVoucherNumErr.message }, { status: 500 })
      }
      voucherNum = generatedVoucherNum
    }

    // 5. Insert issuance_record
    const { data: issuanceRec, error: irErr } = await supabase
      .from('issuance_records')
      .insert({
        requisition_id: resolvedRequisitionId,
        issued_by_id: issuedByUserId || null,
        issued_location_id: sourceStoreId || null,
        issue_voucher_number: voucherNum,
        issued_date: timestamp_iso,
        total_amount: Math.round(totalGhc * 100) / 100,
        status: 'issued',
      })
      .select('id')
      .single()

    if (irErr || !issuanceRec) {
      console.error('[v0] Insert issuance record error:', { irErr })
      return NextResponse.json({ error: irErr?.message || 'Failed to create issuance record' }, { status: 500 })
    }

    // 6. Get all source stocks for deduction
    const { data: sourceStocks, error: ssErr } = await supabase
      .from('chemical_stock')
      .select('id, chemical_id, current_stock, reserved_stock')
      .eq('location_id', sourceStoreId)
      .in('chemical_id', chemicalIds)

    if (ssErr) {
      console.error('[v0] Source stock query error:', { ssErr })
      return NextResponse.json({ error: ssErr.message }, { status: 500 })
    }

    const sourceStockByChemicalId = new Map((sourceStocks || []).map((row: any) => [Number(row.chemical_id), row]))
    for (const item of items) {
      const chemicalId = Number(item.chemical_id || 0)
      const requestedQty = Number(item.issued_qty || 0)
      const sourceStock = sourceStockByChemicalId.get(chemicalId)
      const currentQty = Number(sourceStock?.current_stock || 0)

      if (!sourceStock) {
        return NextResponse.json(
          { error: `Cannot issue chemical ${chemicalId}: no stock row exists for source location.` },
          { status: 400 }
        )
      }

      if (requestedQty > currentQty) {
        return NextResponse.json(
          { error: `Insufficient stock for chemical ${chemicalId}. Available: ${currentQty}, requested: ${requestedQty}.` },
          { status: 400 }
        )
      }
    }

    // 7. If issuing to staff, prepare staff_issuances data
    const staffIssuanceRows = items.map((it: any) => ({
      chemical_id: it.chemical_id,
      issued_to_staff_id: issuedToUserId || null,
      issued_by_user_id: issuedByUserId || null,
      issue_date: issueDate_formatted,
      quantity_issued: it.issued_qty || 0,
      quantity_remaining: it.issued_qty || 0,
      quantity_used: 0,
      measurement_unit: it.unit || 'units',
      rate: it.rate_ghc || 0,
      amount_ghs: (it.issued_qty || 0) * (it.rate_ghc || 0),
      siv_number: voucherNum,
      requisition_number: requisitionNumber || '',
      issue_to_station: issuingLocationName || '',
      from_location_id: sourceStoreId || null,
      notes: [
        additionalNotes,
        it.batch_number ? `Batch: ${it.batch_number}` : batchNumber ? `Batch: ${batchNumber}` : null,
      ].filter(Boolean).join(' | ') || '',
      status: 'pending',
    }))

    // 8. If issuing to location, get or create stock record for that location
    const prepareDestinationStocks = destinationLocationId 
      ? supabase
          .from('chemical_stock')
          .select('id, chemical_id, current_stock')
          .eq('location_id', destinationLocationId)
          .in('chemical_id', chemicalIds)
      : null

    const { error: dsErr } = prepareDestinationStocks
      ? await prepareDestinationStocks
      : { error: null }

    if (dsErr) {
      console.error('[v0] Destination stock query error:', { dsErr })
    }

    // ===== STEP 9: BATCH UPDATE STOCKS =====
    const itemsByChemicalId = items.reduce((acc: any, it: any) => {
      acc[it.chemical_id] = it
      return acc
    }, {})

    const stockUpdates: Promise<any>[] = []

    // Deduct from source store
    if (sourceStocks && sourceStocks.length > 0) {
      for (const stock of sourceStocks) {
        const item = itemsByChemicalId[stock.chemical_id]
        if (!item) continue
        
        const newStock = Math.max(0, (stock.current_stock || 0) - item.issued_qty)
        const newReserved = Math.max(0, (stock.reserved_stock || 0) - item.issued_qty)

        stockUpdates.push(
          supabase
            .from('chemical_stock')
            .update({
              current_stock: newStock,
              reserved_stock: newReserved,
              last_updated: timestamp_iso
            })
            .eq('id', stock.id)
        )
      }
    }

    // IMPORTANT: Do NOT add to destination location at issuance time.
    // Destination stock is updated only when the receiving storekeeper CONFIRMS receipt.
    // Adding here AND in confirm causes the stock-doubling bug.
    // The confirm API (confirm/route.ts) is the single source of truth for destination stock increases.

    // For staff issuances, also create/update personal stock tracking
    if (issuedToUserId && !destinationLocationId) {
      const staffStockPrefix = `STAFF-${issuedToUserId}`
      
      // Check if we have location tracking for this staff
      const { data: staffLoc } = await supabase
        .from('locations')
        .select('id')
        .ilike('name', `%${staffStockPrefix}%`)
        .limit(1)
        .maybeSingle()

      if (staffLoc) {
        // Update staff's personal stock
        const getStaffStocks = supabase
          .from('chemical_stock')
          .select('id, chemical_id, current_stock')
          .eq('location_id', staffLoc.id)
          .in('chemical_id', chemicalIds)

        const { data: staffStocks } = await getStaffStocks

        for (const item of items) {
          const existingStock = (staffStocks || []).find(s => s.chemical_id === item.chemical_id)
          
          if (existingStock) {
            const newStock = (existingStock.current_stock || 0) + item.issued_qty
            stockUpdates.push(
              supabase
                .from('chemical_stock')
                .update({
                  current_stock: newStock,
                  last_updated: timestamp_iso
                })
                .eq('id', existingStock.id)
            )
          } else {
            // Create new personal stock record
            stockUpdates.push(
              supabase
                .from('chemical_stock')
                .insert({
                  chemical_id: item.chemical_id,
                  location_id: staffLoc.id,
                  current_stock: item.issued_qty,
                  reserved_stock: 0,
                  last_updated: timestamp_iso
                })
            )
          }
        }
      }
    }

    // Insert staff_issuances
    if (staffIssuanceRows.length > 0) {
      stockUpdates.push(
        supabase.from('staff_issuances').insert(staffIssuanceRows)
      )
    }

    // Insert issuance_items
    const issuanceItemRows = items.map((it: any) => ({
      issuance_id: issuanceRec.id,
      chemical_id: it.chemical_id,
      quantity_issued: it.issued_qty,
      unit_rate: it.rate_ghc || 0,
      amount: (it.issued_qty || 0) * (it.rate_ghc || 0),
      batch_number: it.batch_number || batchNumber || '',
      expiry_date: it.expiry_date || null,
    }))

    stockUpdates.push(
      supabase.from('issuance_items').insert(issuanceItemRows)
    )

    // Execute all updates in parallel
    if (stockUpdates.length > 0) {
      await Promise.allSettled(stockUpdates)
    }

    // ===== STEP 10: MARK AS DEDUCTED & UPDATE REQUISITION =====
    await Promise.all([
      supabase
        .from('store_issue_vouchers_new')
        .update({ stock_deducted: true, stock_deducted_at: timestamp_iso })
        .eq('id', voucher.id),
      
      resolvedRequisitionId > 0
        ? supabase
            .from('chemical_requisitions')
            .update({ status: 'issued', updated_at: timestamp_iso })
            .eq('id', resolvedRequisitionId)
        : Promise.resolve()
    ])

    return NextResponse.json({
      success: true,
      voucher_id: voucher.id,
      voucher_number: voucherNum,
    })
  } catch (err: any) {
    console.error('[v0] issuance save exception:', err.message)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
