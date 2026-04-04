import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/confirm
 * 
 * Confirms an issuance and moves pending_stock to active_stock (current_stock).
 * This is called when the receiving location confirms receipt of the chemicals.
 * 
 * Request body:
 * {
 *   issuanceId: number,
 *   receivingLocationId: number,
 *   confirmedBy: string (user ID)
 * }
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const { issuanceId, receivingLocationId, confirmedBy } = body

    if (!issuanceId || !receivingLocationId) {
      return NextResponse.json(
        { error: 'Missing required fields: issuanceId, receivingLocationId' },
        { status: 400 }
      )
    }

    // 1. Get the issuance record with all items
    const { data: issuance, error: fetchErr } = await supabase
      .from('issuance_records')
      .select(`
        id,
        status,
        issuance_items (
          id,
          chemical_id,
          quantity_issued
        )
      `)
      .eq('id', issuanceId)
      .single()

    if (fetchErr || !issuance) {
      return NextResponse.json(
        { error: 'Issuance not found' },
        { status: 404 }
      )
    }

    if (issuance.status === 'confirmed') {
      return NextResponse.json(
        { error: 'This issuance has already been confirmed' },
        { status: 400 }
      )
    }

    if (issuance.status === 'cancelled') {
      return NextResponse.json(
        { error: 'Cannot confirm a cancelled issuance' },
        { status: 400 }
      )
    }

    // 2. For each item, move pending_stock to current_stock (active_stock)
    const items = issuance.issuance_items || []
    const confirmationErrors: string[] = []

    for (const item of items) {
      if (!item.chemical_id || !item.quantity_issued) continue

      // Get current stock record for receiving location
      const { data: stockRow, error: stockFetchErr } = await supabase
        .from('chemical_stock')
        .select('id, current_stock, pending_stock')
        .eq('chemical_id', item.chemical_id)
        .eq('location_id', receivingLocationId)
        .maybeSingle()

      if (stockFetchErr) {
        confirmationErrors.push(
          `Error fetching stock for chemical ${item.chemical_id}: ${stockFetchErr.message}`
        )
        continue
      }

      if (stockRow) {
        // Move pending_stock to current_stock
        const pendingAmount = Math.min(
          item.quantity_issued,
          stockRow.pending_stock || 0
        )

        const newCurrentStock = (stockRow.current_stock || 0) + pendingAmount
        const newPendingStock = Math.max(0, (stockRow.pending_stock || 0) - pendingAmount)

        const { error: updateErr } = await supabase
          .from('chemical_stock')
          .update({
            current_stock: newCurrentStock,
            pending_stock: newPendingStock,
            last_updated: new Date().toISOString()
          })
          .eq('id', stockRow.id)

        if (updateErr) {
          confirmationErrors.push(
            `Error updating stock for chemical ${item.chemical_id}: ${updateErr.message}`
          )
        }
      } else {
        confirmationErrors.push(
          `No stock record found for chemical ${item.chemical_id} at location ${receivingLocationId}`
        )
      }
    }

    // 3. Update issuance_records status to 'confirmed'
    const { error: updateIssuanceErr } = await supabase
      .from('issuance_records')
      .update({
        status: 'confirmed',
        confirmed_by: confirmedBy || null,
        confirmed_at: new Date().toISOString()
      })
      .eq('id', issuanceId)

    if (updateIssuanceErr) {
      return NextResponse.json(
        { error: `Failed to update issuance status: ${updateIssuanceErr.message}` },
        { status: 500 }
      )
    }

    // 4. Update chemical_issuances table if it exists (for backward compatibility)
    await supabase
      .from('chemical_issuances')
      .update({
        confirmed: true,
        confirmed_at: new Date().toISOString()
      })
      .eq('id', issuanceId)

    return NextResponse.json({
      success: true,
      message: 'Issuance confirmed successfully',
      issuanceId,
      confirmationErrors: confirmationErrors.length > 0 ? confirmationErrors : undefined
    })
  } catch (error: any) {
    console.error('[v0] Error confirming issuance:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}
