import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { reconcileChemicalStockForLocation } from '@/lib/server/stock-reconciliation'
import { isAdminRole, isCentralKeeperRole, isRegionalStoreKeeperRole } from '@/lib/role-utils'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: Request) {
  const supabase = getAdmin()

  try {
    const body = await req.json()
    const { requisitionId, requisitionNumber, confirmedBy, confirmedByName, notes } = body || {}

    if (!requisitionId && !requisitionNumber) {
      return NextResponse.json({ error: 'Missing requisitionId or requisitionNumber' }, { status: 400 })
    }

    const requisitionQuery = supabase
      .from('chemical_requisitions')
      .select('id, requisition_number, status, requested_by, location_id, purpose')

    const { data: requisition, error: requisitionError } = requisitionId
      ? await requisitionQuery.eq('id', requisitionId).maybeSingle()
      : await requisitionQuery.eq('requisition_number', requisitionNumber).maybeSingle()

    if (requisitionError || !requisition) {
      return NextResponse.json({ error: 'Requisition not found' }, { status: 404 })
    }

    const { data: vouchers } = await supabase
      .from('store_issue_vouchers_new')
      .select('id, issued_by, location_id, received_at, stock_deducted')
      .eq('requisition_id', requisition.id)

    const { data: staffIssuances } = await supabase
      .from('staff_issuances')
      .select('id, issued_to_staff_id, status, requisition_number')
      .eq('requisition_number', requisition.requisition_number)
      .eq('is_deactivated', false)

    const { data: chemicalIssuances } = await supabase
      .from('chemical_issuances')
      .select('id, confirmed, to_location_id, issued_by')
      .eq('requisition_id', requisition.id)

    // Enforce workflow: confirmation only after storekeeper/regional SK issuance and voucher generation.
    const issuedVoucherRows = (vouchers || []).filter((row: any) => Number(row?.issued_by || 0) > 0 && Boolean(row?.stock_deducted))
    if (issuedVoucherRows.length === 0) {
      return NextResponse.json(
        { error: 'Confirmation is not allowed yet. A storekeeper must first issue and generate a deducted voucher for this requisition.' },
        { status: 400 }
      )
    }

    const voucherIssuerIds = Array.from(new Set(issuedVoucherRows.map((row: any) => Number(row.issued_by || 0)).filter(Boolean)))
    if (voucherIssuerIds.length === 0) {
      return NextResponse.json(
        { error: 'Confirmation is blocked because voucher issuer information is missing.' },
        { status: 400 }
      )
    }

    const { data: voucherIssuerUsers, error: voucherIssuerUsersError } = await supabase
      .from('qcc_users')
      .select('id, user_roles(name)')
      .in('id', voucherIssuerIds)

    if (voucherIssuerUsersError) {
      return NextResponse.json({ error: `Failed to validate voucher issuer role: ${voucherIssuerUsersError.message}` }, { status: 500 })
    }

    const hasAuthorizedIssuer = (voucherIssuerUsers || []).some((issuer: any) => {
      const roleName = Array.isArray(issuer?.user_roles) ? issuer.user_roles[0]?.name : issuer?.user_roles?.name
      return isAdminRole(roleName) || isCentralKeeperRole(roleName) || isRegionalStoreKeeperRole(roleName)
    })

    if (!hasAuthorizedIssuer) {
      return NextResponse.json(
        { error: 'Confirmation is not allowed. Voucher must be issued by an authorized store keeper or regional store keeper.' },
        { status: 403 }
      )
    }

    let effectiveStaffIssuanceCount = (staffIssuances || []).length

    const alreadyConfirmed = (vouchers || []).some((row: any) => !!row.received_at) || (staffIssuances || []).some((row: any) => ['received', 'in_use', 'confirmed'].includes(String(row.status || '').toLowerCase()))
    const nowIso = new Date().toISOString()

    const { error: reqUpdateError } = await supabase
      .from('chemical_requisitions')
      .update({
        updated_at: nowIso,
      })
      .eq('id', requisition.id)

    if (reqUpdateError) {
      return NextResponse.json({ error: `Failed to update requisition timestamp: ${reqUpdateError.message}` }, { status: 500 })
    }

    if ((staffIssuances || []).length > 0) {
      const { error: staffUpdateError } = await supabase
        .from('staff_issuances')
        .update({
          status: 'received',
          staff_received_signature: confirmedByName || 'Confirmed',
          updated_at: nowIso,
        })
        .eq('requisition_number', requisition.requisition_number)
        .eq('is_deactivated', false)

      if (staffUpdateError) {
        return NextResponse.json({ error: `Failed to update staff issuances: ${staffUpdateError.message}` }, { status: 500 })
      }
    } else if ((chemicalIssuances || []).length === 0 && requisition.requested_by) {
      const [{ data: requisitionItems, error: itemsError }, { data: voucherRecord, error: voucherError }] = await Promise.all([
        supabase
          .from('requisition_items')
          .select('id, chemical_id, quantity_figures, unit_rate, amount_ghc, chemical:chemical_id(name, measurement_unit)')
          .eq('requisition_id', requisition.id),
        supabase
          .from('store_issue_vouchers_new')
          .select('voucher_number, issued_by, location_id, issue_to, station, issued_at')
          .eq('requisition_id', requisition.id)
          .order('issued_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      if (itemsError) {
        return NextResponse.json({ error: `Failed to load requisition items: ${itemsError.message}` }, { status: 500 })
      }

      if (voucherError) {
        return NextResponse.json({ error: `Failed to load voucher for backfill: ${voucherError.message}` }, { status: 500 })
      }

      const issueDate = String((voucherRecord as any)?.issued_at || nowIso).split('T')[0]
      const fallbackRows = (requisitionItems || []).map((item: any) => ({
        chemical_id: item.chemical_id,
        issued_to_staff_id: requisition.requested_by,
        issued_by_user_id: (voucherRecord as any)?.issued_by || confirmedBy || requisition.requested_by || 1,
        issue_date: issueDate,
        quantity_issued: Number(item.quantity_figures || 0),
        quantity_remaining: Number(item.quantity_figures || 0),
        quantity_used: 0,
        measurement_unit: item.chemical?.measurement_unit || 'units',
        rate: Number(item.unit_rate || 0),
        amount_ghs: Number(item.amount_ghc || 0),
        siv_number: (voucherRecord as any)?.voucher_number || `REQ-${requisition.requisition_number}`,
        requisition_number: requisition.requisition_number || '',
        issue_to_station: (voucherRecord as any)?.issue_to || (voucherRecord as any)?.station || '',
        from_location_id: (voucherRecord as any)?.location_id || requisition.location_id || null,
        notes: notes || `Backfilled from confirmed requisition ${requisition.requisition_number}`,
        status: 'received',
        staff_received_signature: confirmedByName || 'Confirmed',
      }))

      if (fallbackRows.length > 0) {
        const { error: backfillError } = await supabase
          .from('staff_issuances')
          .insert(fallbackRows as any)

        if (backfillError) {
          return NextResponse.json({ error: `Failed to backfill staff issuances: ${backfillError.message}` }, { status: 500 })
        }

        effectiveStaffIssuanceCount = fallbackRows.length
      }
    }

    const pendingChemicalIssuances = (chemicalIssuances || [])
      .filter((row: any) => row && !row.confirmed)

    const pendingChemicalIssuanceIds = pendingChemicalIssuances.map((row: any) => row.id)

    if (pendingChemicalIssuanceIds.length > 0) {
      const { error: chemicalUpdateError } = await supabase
        .from('chemical_issuances')
        .update({ confirmed: true } as any)
        .in('id', pendingChemicalIssuanceIds)

      if (chemicalUpdateError) {
        return NextResponse.json({ error: `Failed to confirm chemical issuances: ${chemicalUpdateError.message}` }, { status: 500 })
      }

      await supabase.from('issuance_confirmations').insert(
        pendingChemicalIssuanceIds.map((issuanceId: number) => ({
          issuance_id: issuanceId,
          receiver_id: confirmedBy || null,
          delivery_location_id: requisition.location_id || null,
          confirmed_at: nowIso,
          notes: notes || `Receipt confirmed for requisition ${requisition.requisition_number}`,
        })) as any
      )

      const { data: confirmedIssuanceRows, error: confirmedIssuanceRowsError } = await supabase
        .from('chemical_issuances')
        .select('chemical_id, to_location_id')
        .in('id', pendingChemicalIssuanceIds)

      if (confirmedIssuanceRowsError) {
        return NextResponse.json({ error: `Failed to load confirmed issuance rows: ${confirmedIssuanceRowsError.message}` }, { status: 500 })
      }

      const uniqueReconciliations = new Set(
        (confirmedIssuanceRows || [])
          .map((row: any) => `${Number(row.to_location_id || 0)}:${Number(row.chemical_id || 0)}`)
          .filter((key) => key !== '0:0')
      )

      for (const reconciliationKey of uniqueReconciliations) {
        const [locationIdText, chemicalIdText] = reconciliationKey.split(':')
        await reconcileChemicalStockForLocation(
          supabase,
          Number(locationIdText),
          Number(chemicalIdText),
          { timestamp: nowIso }
        )
      }
    }

    if ((vouchers || []).length > 0) {
      const { error: voucherUpdateError } = await supabase
        .from('store_issue_vouchers_new')
        .update({
          received_at: nowIso,
          received_by: confirmedBy || null,
        })
        .eq('requisition_id', requisition.id)

      if (voucherUpdateError) {
        return NextResponse.json({ error: `Failed to update voucher receipt: ${voucherUpdateError.message}` }, { status: 500 })
      }
    }

    const issuerIds = Array.from(
      new Set(
        [
          ...((vouchers || []).map((row: any) => row.issued_by)),
          ...((chemicalIssuances || []).map((row: any) => row.issued_by)),
        ].filter(Boolean)
      )
    )

    if (issuerIds.length > 0) {
      await supabase.from('authorization_notifications').insert(
        issuerIds.map((issuerId: number) => ({
          user_id: issuerId,
          title: `Requisition ${requisition.requisition_number} - Receipt Confirmed`,
          description: `${confirmedByName || 'User'} confirmed receipt of issued chemicals for requisition ${requisition.requisition_number}.`,
          type: 'receipt_confirmed',
          related_request_id: requisition.id,
          read: false,
        })) as any
      )
    }

    return NextResponse.json({
      success: true,
      requisitionId: requisition.id,
      requisitionNumber: requisition.requisition_number,
      updatedStaffIssuances: effectiveStaffIssuanceCount,
      updatedChemicalIssuances: pendingChemicalIssuanceIds.length,
      alreadyConfirmed,
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Internal server error', details: error?.message || 'Unknown error' },
      { status: 500 }
    )
  }
}