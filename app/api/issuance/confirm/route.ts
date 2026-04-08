import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isCentralKeeperRole } from '@/lib/role-utils'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/confirm
 *
 * CONFIRMATION = RECEIPT ACKNOWLEDGMENT ONLY.
 * Stock quantities are already moved at issuance time (save API).
 * Confirmation MUST NOT modify any stock values - doing so causes double-counting.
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

    // 2. Role-based access control: only authorised roles can confirm
    // Regional issuances (from HO-Nsawam to Region) → only Regional Store Keeper
    // Regional to District/Zone → only District Officer or Zonal Officer
    if (confirmedByRole) {
      const allowedRoles = [
        'Regional Store Keeper',
        'Regional Storekeeper',
        'District Store Keeper',
        'District Storekeeper',
        'District Officer',
        'Zonal Officer',
        'Zonal Head',
        'Head Office Central Stores Keeper',
        'Head Office Storekeeper',
        'Admin',
      ]
      const isAllowed = isCentralKeeperRole(confirmedByRole) || allowedRoles.some(r =>
        confirmedByRole.toLowerCase().includes(r.toLowerCase())
      )
      if (!isAllowed) {
        return NextResponse.json(
          { error: 'You do not have permission to confirm this issuance' },
          { status: 403 }
        )
      }
    }

    // 3. Mark as confirmed ONLY - NO stock changes
    const timestamp = new Date().toISOString()

    const { error: updateErr } = await supabase
      .from('chemical_issuances')
      .update({
        confirmed: true,
        confirmed_at: timestamp,
      } as any)
      .eq('id', issuanceId)

    if (updateErr) {
      return NextResponse.json(
        { error: `Failed to confirm issuance: ${updateErr.message}` },
        { status: 500 }
      )
    }

    // 4. Log the confirmation in issuance_confirmations for audit trail
    await supabase.from('issuance_confirmations').insert({
      issuance_id: issuanceId,
      receiver_id: confirmedBy || null,
      delivery_location_id: receivingLocationId || issuance.to_location_id || null,
      confirmed_at: timestamp,
      notes: `Confirmed by user ${confirmedBy} (role: ${confirmedByRole || 'unknown'})`,
    } as any)

    // 5. Notify issuer (non-blocking)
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
      message: 'Issuance confirmed. Stock was already updated at issuance time - no stock changes made.',
      issuanceId,
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}
