import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isAdminRole, isCentralKeeperRole, isDistrictOfficerRole, isRegionalStoreKeeperRole, isZonalRole } from '@/lib/role-utils'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/confirm
 *
 * CONFIRMATION = RECEIPT ACKNOWLEDGMENT at destination.
 * Source stock is deducted at issuance save time.
 * Destination stock must be incremented exactly once on confirmation.
 *
 * Lifecycle: Issued → Pending Confirmation → Confirmed
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const { issuanceId, receivingLocationId, confirmedBy, confirmedByRole } = body

    if (!issuanceId) {
      return NextResponse.json(
        { error: 'Missing required field: issuanceId' },
        { status: 400 }
      )
    }

    // 1. Fetch issuance and guard against double-confirmation (idempotency)
    const { data: issuance, error: fetchErr } = await supabase
      .from('chemical_issuances')
      .select('id, chemical_id, number_of_units, confirmed, to_location_id, from_location_id, issued_by')
      .eq('id', issuanceId)
      .single()

    if (fetchErr || !issuance) {
      return NextResponse.json({ error: 'Issuance not found' }, { status: 404 })
    }

    if (issuance.confirmed) {
      // Idempotent - already confirmed, return success without doing anything
      return NextResponse.json({
        success: true,
        message: 'Issuance was already confirmed',
        issuanceId,
        alreadyConfirmed: true,
      })
    }

    // 2. Role-based access control: resolve the confirmer from the database when possible.
    let effectiveRoleName = String(confirmedByRole || '')

    if (confirmedBy) {
      const { data: confirmer, error: confirmerErr } = await supabase
        .from('qcc_users')
        .select('id, status, is_deactivated, user_roles(name)')
        .eq('id', confirmedBy)
        .maybeSingle()

      if (confirmerErr || !confirmer) {
        return NextResponse.json({ error: 'Confirming user not found' }, { status: 404 })
      }

      const isInactive = confirmer.is_deactivated === true || confirmer.status === 'inactive' || confirmer.status === 'deactivated'
      if (isInactive) {
        return NextResponse.json({ error: 'Confirming account is deactivated' }, { status: 403 })
      }

      effectiveRoleName = String((confirmer.user_roles as any)?.name || effectiveRoleName)
    }

    const isAllowed =
      isAdminRole(effectiveRoleName) ||
      isCentralKeeperRole(effectiveRoleName) ||
      isRegionalStoreKeeperRole(effectiveRoleName) ||
      isDistrictOfficerRole(effectiveRoleName) ||
      isZonalRole(effectiveRoleName)

    if (!isAllowed) {
      return NextResponse.json(
        { error: 'You do not have permission to confirm this issuance' },
        { status: 403 }
      )
    }

    // 3. Mark as confirmed
    const timestamp = new Date().toISOString()

    const { error: updateErr } = await supabase
      .from('chemical_issuances')
      .update({
        confirmed: true,
      } as any)
      .eq('id', issuanceId)

    if (updateErr) {
      return NextResponse.json(
        { error: `Failed to confirm issuance: ${updateErr.message}` },
        { status: 500 }
      )
    }

    // 4. Increment destination location stock exactly once.
    // Idempotency is guaranteed by the early return when issuance.confirmed is already true.
    const destinationLocationId = Number(receivingLocationId || issuance.to_location_id || 0)
    const chemicalId = Number(issuance.chemical_id || 0)
    const qty = Number(issuance.number_of_units || 0)

    if (destinationLocationId > 0 && chemicalId > 0 && qty > 0) {
      const { data: destStock, error: destStockErr } = await supabase
        .from('chemical_stock')
        .select('id, current_stock')
        .eq('location_id', destinationLocationId)
        .eq('chemical_id', chemicalId)
        .maybeSingle()

      if (destStockErr) {
        return NextResponse.json(
          { error: `Failed to fetch destination stock: ${destStockErr.message}` },
          { status: 500 }
        )
      }

      if (destStock?.id) {
        const newStock = Number(destStock.current_stock || 0) + qty
        const { error: upErr } = await supabase
          .from('chemical_stock')
          .update({
            current_stock: Math.max(0, newStock),
            last_updated: timestamp,
          } as any)
          .eq('id', destStock.id)

        if (upErr) {
          return NextResponse.json(
            { error: `Failed to update destination stock: ${upErr.message}` },
            { status: 500 }
          )
        }
      } else {
        const { error: insErr } = await supabase
          .from('chemical_stock')
          .insert({
            chemical_id: chemicalId,
            location_id: destinationLocationId,
            current_stock: qty,
            reserved_stock: 0,
            minimum_stock: 0,
            maximum_stock: 0,
            last_updated: timestamp,
          } as any)

        if (insErr) {
          return NextResponse.json(
            { error: `Failed to create destination stock row: ${insErr.message}` },
            { status: 500 }
          )
        }
      }
    }

    // 5. Log the confirmation in issuance_confirmations for audit trail
    await supabase.from('issuance_confirmations').insert({
      issuance_id: issuanceId,
      receiver_id: confirmedBy || null,
      delivery_location_id: receivingLocationId || issuance.to_location_id || null,
      confirmed_at: timestamp,
      notes: `Confirmed by user ${confirmedBy} (role: ${effectiveRoleName || 'unknown'})`,
    } as any)

    // 6. Notify issuer (non-blocking)
    if (issuance.issued_by) {
      await supabase.from('authorization_notifications').insert({
        user_id: issuance.issued_by,
        title: 'Issuance Confirmed',
        description: `Receipt of ${issuance.number_of_units} units confirmed at destination location`,
        type: 'issuance_confirmed',
        related_issuance_id: issuanceId,
        read: false,
      } as any)
    }

    return NextResponse.json({
      success: true,
      message: 'Issuance confirmed and destination stock updated successfully.',
      issuanceId,
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}
