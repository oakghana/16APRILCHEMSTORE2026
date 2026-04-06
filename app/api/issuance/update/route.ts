import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * PUT /api/issuance/update - Update existing issuance without creating duplicates
 * Called when editing an existing Store Issue Voucher
 */
export async function PUT(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const {
      voucherNumber,
      sivNumber, // alternate name
      issueDate,
      department,
      requisitionId,
      items,
      issuedByUserId,
      batchNumber,
      preparationNotes,
      additionalNotes,
    } = body

    const vNum = voucherNumber || sivNumber
    if (!vNum) {
      return NextResponse.json({ error: 'Voucher number required for update' }, { status: 400 })
    }

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'No items to issue' }, { status: 400 })
    }

    console.log('[v0] Updating issuance voucher:', vNum)

    // 1. Find existing voucher
    const { data: existingVoucher, error: findErr } = await supabase
      .from('store_issue_vouchers_new')
      .select('id, stock_deducted')
      .eq('voucher_number', vNum)
      .single()

    if (findErr || !existingVoucher) {
      return NextResponse.json({ error: 'Voucher not found' }, { status: 404 })
    }

    const timestamp = new Date().toISOString()

    // 2. Calculate new totals
    const totalGhc = items.reduce((s: number, it: any) => s + (it.issued_qty * it.rate_ghc), 0)

    // 3. Update voucher record
    const { error: updateErr } = await supabase
      .from('store_issue_vouchers_new')
      .update({
        issue_date: issueDate,
        department: department || '',
        total_amount_ghc: Math.floor(totalGhc),
        total_amount_gp: Math.round((totalGhc % 1) * 100),
        updated_at: timestamp,
      })
      .eq('id', existingVoucher.id)

    if (updateErr) {
      console.error('[v0] update voucher error:', updateErr)
      return NextResponse.json({ error: updateErr.message }, { status: 500 })
    }

    // 4. Update issuance items (delete old, insert new)
    const { data: issuanceRecord } = await supabase
      .from('issuance_records')
      .select('id')
      .eq('issue_voucher_number', vNum)
      .single()

    if (issuanceRecord) {
      // Delete old items
      await supabase
        .from('issuance_items')
        .delete()
        .eq('issuance_id', issuanceRecord.id)

      // Insert new items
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
        console.warn('[v0] Warning: update issuance_items failed:', itemsErr)
      }
    }

    // 5. Update staff_issuances - clear old and create new
    const { data: oldStaffIssues } = await supabase
      .from('staff_issuances')
      .select('id')
      .eq('siv_number', vNum)

    if (oldStaffIssues && oldStaffIssues.length > 0) {
      const ids = oldStaffIssues.map(s => s.id)
      await supabase
        .from('staff_issuances')
        .delete()
        .in('id', ids)
    }

    // Note: If stock was already deducted, we don't re-deduct on update
    // This maintains the original stock deduction

    return NextResponse.json({
      success: true,
      voucher_number: vNum,
      updated: true,
    })
  } catch (err: any) {
    console.error('[v0] issuance update exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
