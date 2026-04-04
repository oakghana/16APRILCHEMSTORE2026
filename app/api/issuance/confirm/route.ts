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
 * Confirms an issuance from chemical_issuances table and moves pending_stock to active_stock (current_stock).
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

    console.log('[v0] Confirming issuance:', issuanceId, 'at location:', receivingLocationId)

    // 1. Get the issuance record from chemical_issuances
    const { data: issuance, error: fetchErr } = await supabase
      .from('chemical_issuances')
      .select(`
        id,
        chemical_id,
        number_of_units,
        confirmed
      `)
      .eq('id', issuanceId)
      .single()

    if (fetchErr) {
      console.error('[v0] Fetch error:', fetchErr)
      return NextResponse.json(
        { error: 'Issuance not found' },
        { status: 404 }
      )
    }

    if (!issuance) {
      return NextResponse.json(
        { error: 'Issuance not found' },
        { status: 404 }
      )
    }

    if (issuance.confirmed) {
      return NextResponse.json(
        { error: 'This issuance has already been confirmed' },
        { status: 400 }
      )
    }

    console.log('[v0] Found issuance:', issuance)

    // 2. Move pending_stock to current_stock for the chemical at receiving location
    const chemicalId = issuance.chemical_id
    const quantityToConfirm = issuance.number_of_units

    if (chemicalId && quantityToConfirm) {
      // Get current stock record for receiving location
      const { data: stockRow, error: stockFetchErr } = await supabase
        .from('chemical_stock')
        .select('id, current_stock, pending_stock')
        .eq('chemical_id', chemicalId)
        .eq('location_id', receivingLocationId)
        .maybeSingle()

      console.log('[v0] Stock row found:', stockRow, 'fetch error:', stockFetchErr)

      if (stockFetchErr) {
        console.error('[v0] Error fetching stock:', stockFetchErr)
        return NextResponse.json(
          { error: `Error fetching stock for chemical ${chemicalId}: ${stockFetchErr.message}` },
          { status: 500 }
        )
      }

      if (stockRow) {
        // Move pending_stock to current_stock
        const pendingAmount = Math.min(
          quantityToConfirm,
          stockRow.pending_stock || 0
        )

        const newCurrentStock = (stockRow.current_stock || 0) + pendingAmount
        const newPendingStock = Math.max(0, (stockRow.pending_stock || 0) - pendingAmount)

        console.log('[v0] Updating stock - pending:', pendingAmount, 'new current:', newCurrentStock, 'new pending:', newPendingStock)

        const { error: updateErr } = await supabase
          .from('chemical_stock')
          .update({
            current_stock: newCurrentStock,
            pending_stock: newPendingStock,
            last_updated: new Date().toISOString()
          })
          .eq('id', stockRow.id)

        if (updateErr) {
          console.error('[v0] Stock update error:', updateErr)
          return NextResponse.json(
            { error: `Error updating stock for chemical ${chemicalId}: ${updateErr.message}` },
            { status: 500 }
          )
        }
      } else {
        // Create a new stock record if it doesn't exist (should not normally happen)
        console.warn('[v0] No stock record found for chemical', chemicalId, 'at location', receivingLocationId)
        const { error: insertErr } = await supabase
          .from('chemical_stock')
          .insert({
            chemical_id: chemicalId,
            location_id: receivingLocationId,
            current_stock: quantityToConfirm,
            pending_stock: 0,
            last_updated: new Date().toISOString()
          })

        if (insertErr) {
          console.error('[v0] Error inserting stock:', insertErr)
          return NextResponse.json(
            { error: `Error creating stock record for chemical ${chemicalId}: ${insertErr.message}` },
            { status: 500 }
          )
        }
      }
    }

    // 3. Update chemical_issuances status to confirmed
    const { error: updateIssuanceErr } = await supabase
      .from('chemical_issuances')
      .update({
        confirmed: true,
        confirmed_at: new Date().toISOString()
      })
      .eq('id', issuanceId)

    if (updateIssuanceErr) {
      console.error('[v0] Error updating issuance:', updateIssuanceErr)
      return NextResponse.json(
        { error: `Failed to update issuance status: ${updateIssuanceErr.message}` },
        { status: 500 }
      )
    }

    console.log('[v0] Issuance confirmed successfully')

    return NextResponse.json({
      success: true,
      message: 'Issuance confirmed successfully',
      issuanceId
    })
  } catch (error: any) {
    console.error('[v0] Error confirming issuance:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}
