import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/save
 * Saves a store issue voucher, inserts staff_issuances rows, deducts stock.
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const {
      sivNumber,
      issueDate,
      department,
      issuedToUserId,   // qcc_users.id
      issuedToName,     // display name
      issuedToTitle,    // their role/rank
      issuingLocationId,
      issuingLocationName,
      destinationLocationId,
      requisitionId,
      requisitionNumber,
      batchNumber,
      preparationNotes,
      additionalNotes,
      issuedByUserId,
      items,            // array of { chemical_id, chemical_name, issued_qty, rate_ghc, unit, batch_number, expiry_date }
    } = body

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'No items to issue' }, { status: 400 })
    }

    // 1. Generate a guaranteed-unique voucher number.
    // If the same requisition already has a voucher, reuse it (idempotent retry).
    if (requisitionId) {
      const { data: existing } = await supabase
        .from('store_issue_vouchers_new')
        .select('voucher_number')
        .eq('requisition_id', requisitionId)
        .maybeSingle()
      if (existing?.voucher_number) {
        // Already issued — return the existing record instead of inserting a duplicate
        return NextResponse.json({ voucher_number: existing.voucher_number, already_issued: true })
      }
    }

    // Build a fresh unique number: prefix from location code + auto-incrementing suffix
    let voucherNum = sivNumber?.trim() || ''
    if (!voucherNum) {
      // Derive a short prefix from the issuing location name (first 2 chars, uppercase)
      const prefix = (issuingLocationName || 'QC').slice(0, 2).toUpperCase().replace(/\s/g, '')
      const { data: latest } = await supabase
        .from('store_issue_vouchers_new')
        .select('voucher_number')
        .ilike('voucher_number', `${prefix}-%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const lastNum = latest?.voucher_number
        ? parseInt(latest.voucher_number.split('-').pop() || '0', 10)
        : 0
      voucherNum = `${prefix}-${lastNum + 1}`
    }

    // Ensure uniqueness even when client supplies a number — append timestamp suffix on collision
    const { data: conflict } = await supabase
      .from('store_issue_vouchers_new')
      .select('id')
      .eq('voucher_number', voucherNum)
      .maybeSingle()
    if (conflict) {
      voucherNum = `${voucherNum}-${Date.now().toString().slice(-5)}`
    }

    // 2. Calculate totals
    const totalGhc = items.reduce((s: number, it: any) => s + (it.issued_qty * it.rate_ghc), 0)

    // 3. Insert store_issue_vouchers_new record
    const { data: voucher, error: vErr } = await supabase
      .from('store_issue_vouchers_new')
      .insert({
        voucher_number: voucherNum,
        requisition_id: requisitionId || null,
        department: department || '',
        issue_to: issuedToName || '',
        receiver_title: issuedToTitle || '',
        station: issuingLocationName || '',
        issued_by: issuedByUserId || null,
        issued_at: new Date().toISOString(),
        location_id: issuingLocationId || null,
        total_amount_ghc: Math.floor(totalGhc),
        total_amount_gp: Math.round((totalGhc % 1) * 100),
        stock_deducted: false,
      })
      .select()
      .single()

    if (vErr) {
      console.error('[v0] save voucher error:', vErr)
      return NextResponse.json({ error: vErr.message }, { status: 500 })
    }

    // 4. Insert issuance_records row (parent for issuance_items FK)
    const { data: issuanceRecord, error: irErr } = await supabase
      .from('issuance_records')
      .insert({
        requisition_id: requisitionId || null,
        issued_by_id: issuedByUserId || null,
        issued_location_id: issuingLocationId || null,
        issue_voucher_number: voucherNum,
        issued_date: new Date().toISOString(),
        total_amount: Math.round(totalGhc * 100) / 100,
        status: 'issued',
      })
      .select('id')
      .single()

    if (irErr) {
      console.error('[v0] insert issuance_records error:', irErr)
      return NextResponse.json({ error: irErr.message }, { status: 500 })
    }

    // 5. Insert issuance_items rows linked to the issuance_record (not the voucher)
    const issuanceItemRows = items.map((it: any) => ({
      issuance_id: issuanceRecord.id,
      chemical_id: it.chemical_id,
      quantity_issued: it.issued_qty,
      unit_rate: it.rate_ghc || 0,
      amount: (it.issued_qty || 0) * (it.rate_ghc || 0),
      batch_number: it.batch_number || batchNumber || '',
      expiry_date: it.expiry_date || null,
    }))

    const { error: itemsErr } = await supabase
      .from('issuance_items')
      .insert(issuanceItemRows)

    if (itemsErr) {
      console.error('[v0] insert issuance_items error:', itemsErr)
    }

    // 6. Insert staff_issuances rows (one per chemical item)
    // Note: staff_issuances has no batch_number column — stored in siv_number/notes instead
    for (const it of items) {
      const { error: siErr } = await supabase
        .from('staff_issuances')
        .insert({
          chemical_id: it.chemical_id,
          issued_to_staff_id: issuedToUserId || null,
          issued_by_user_id: issuedByUserId || null,
          issue_date: issueDate || new Date().toISOString().split('T')[0],
          quantity_issued: it.issued_qty,
          quantity_remaining: it.issued_qty,
          quantity_used: 0,
          measurement_unit: it.unit || 'units',
          rate: it.rate_ghc || 0,
          amount_ghs: (it.issued_qty || 0) * (it.rate_ghc || 0),
          siv_number: voucherNum,
          requisition_number: requisitionNumber || '',
          issue_to_station: issuingLocationName || '',
          from_location_id: issuingLocationId || null,
          notes: [
            additionalNotes,
            it.batch_number ? `Batch: ${it.batch_number}` : batchNumber ? `Batch: ${batchNumber}` : null,
          ].filter(Boolean).join(' | ') || '',
          status: 'active',
        })
      if (siErr) {
        console.error('[v0] staff_issuances insert error:', siErr)
      }
    }

    // 7. Deduct stock from chemical_stock (issuing location)
    const stockErrors: string[] = []
    for (const it of items) {
      if (!it.chemical_id || !it.issued_qty) continue

      const { data: stockRow, error: fetchErr } = await supabase
        .from('chemical_stock')
        .select('id, current_stock')
        .eq('chemical_id', it.chemical_id)
        .eq('location_id', issuingLocationId)
        .maybeSingle()

      if (fetchErr) {
        stockErrors.push(`Fetch stock error for chemical ${it.chemical_id}: ${fetchErr.message}`)
        continue
      }

      if (stockRow) {
        const newStock = Math.max(0, (stockRow.current_stock || 0) - it.issued_qty)
        const { error: updateErr } = await supabase
          .from('chemical_stock')
          .update({ current_stock: newStock, last_updated: new Date().toISOString() })
          .eq('id', stockRow.id)

        if (updateErr) {
          stockErrors.push(`Update stock error for chemical ${it.chemical_id}: ${updateErr.message}`)
        }
      } else {
        // No stock row for this location — try without location filter
        const { data: anyStock } = await supabase
          .from('chemical_stock')
          .select('id, current_stock, location_id')
          .eq('chemical_id', it.chemical_id)
          .order('current_stock', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (anyStock) {
          const newStock = Math.max(0, (anyStock.current_stock || 0) - it.issued_qty)
          await supabase
            .from('chemical_stock')
            .update({ current_stock: newStock, last_updated: new Date().toISOString() })
            .eq('id', anyStock.id)
        }
      }
    }

    // 7b. CREATE PENDING STOCK for receiving location (until confirmation)
    // This ensures receiving location sees the stock but cannot use it until confirmed
    if (destinationLocationId) {
      for (const it of items) {
        if (!it.chemical_id || !it.issued_qty) continue

        const { data: receivingStock } = await supabase
          .from('chemical_stock')
          .select('id, pending_stock')
          .eq('chemical_id', it.chemical_id)
          .eq('location_id', destinationLocationId)
          .maybeSingle()

        if (receivingStock) {
          // Update pending_stock if row exists
          const { error: pendingErr } = await supabase
            .from('chemical_stock')
            .update({
              pending_stock: (receivingStock.pending_stock || 0) + it.issued_qty,
              last_updated: new Date().toISOString()
            })
            .eq('id', receivingStock.id)

          if (pendingErr) {
            console.error('[v0] Error updating pending_stock:', pendingErr)
          }
        } else {
          // Create new row with pending_stock only (active_stock = 0)
          const { error: createErr } = await supabase
            .from('chemical_stock')
            .insert({
              chemical_id: it.chemical_id,
              location_id: destinationLocationId,
              current_stock: 0,
              minimum_stock: 0,
              pending_stock: it.issued_qty,
              last_updated: new Date().toISOString()
            })

          if (createErr) {
            console.error('[v0] Error creating pending_stock:', createErr)
          }
        }
      }
    }

    // 7. Mark voucher stock_deducted = true
    await supabase
      .from('store_issue_vouchers_new')
      .update({ stock_deducted: true, stock_deducted_at: new Date().toISOString() })
      .eq('id', voucher.id)

    // 8. Update requisition status to 'issued'
    if (requisitionId) {
      await supabase
        .from('chemical_requisitions')
        .update({ status: 'issued', updated_at: new Date().toISOString() })
        .eq('id', requisitionId)
    }

    return NextResponse.json({
      success: true,
      voucher_id: voucher.id,
      voucher_number: voucherNum,
      stock_errors: stockErrors,
    })
  } catch (err: any) {
    console.error('[v0] issuance save exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
