import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/stock/reserve
 * 
 * Reserves stock when a requisition is approved (adds to reserved_stock).
 * This ensures approvers see true available stock for decision-making.
 * 
 * Request body:
 * {
 *   requisitionId: number,
 *   locationId: number,
 *   items: Array<{ chemical_id: number, quantity: number }>
 * }
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const { requisitionId, locationId, items } = body

    if (!locationId || !items || items.length === 0) {
      return NextResponse.json(
        { error: 'Missing required fields: locationId, items' },
        { status: 400 }
      )
    }

    const results: { chemical_id: number; reserved: number; new_reserved_stock: number }[] = []
    const errors: string[] = []

    for (const item of items) {
      const { chemical_id, quantity } = item
      if (!chemical_id || !quantity) continue

      // Get current stock at location
      const { data: stockRow, error: fetchErr } = await supabase
        .from('chemical_stock')
        .select('id, current_stock, reserved_stock')
        .eq('chemical_id', chemical_id)
        .eq('location_id', locationId)
        .maybeSingle()

      if (fetchErr) {
        errors.push(`Error fetching stock for chemical ${chemical_id}: ${fetchErr.message}`)
        continue
      }

      if (stockRow) {
        // Add to reserved_stock
        const newReserved = (stockRow.reserved_stock || 0) + quantity
        const { error: updateErr } = await supabase
          .from('chemical_stock')
          .update({
            reserved_stock: newReserved,
            last_updated: new Date().toISOString()
          })
          .eq('id', stockRow.id)

        if (updateErr) {
          errors.push(`Error updating reserved_stock for chemical ${chemical_id}: ${updateErr.message}`)
        } else {
          results.push({
            chemical_id,
            reserved: quantity,
            new_reserved_stock: newReserved
          })
        }
      } else {
        // No stock row exists - create one with reserved_stock only
        const { error: insertErr } = await supabase
          .from('chemical_stock')
          .insert({
            chemical_id,
            location_id: locationId,
            current_stock: 0,
            reserved_stock: quantity,
            last_updated: new Date().toISOString()
          })

        if (insertErr) {
          errors.push(`Error creating stock record for chemical ${chemical_id}: ${insertErr.message}`)
        } else {
          results.push({
            chemical_id,
            reserved: quantity,
            new_reserved_stock: quantity
          })
        }
      }
    }

    return NextResponse.json({
      success: true,
      requisitionId,
      results,
      errors: errors.length > 0 ? errors : undefined
    })
  } catch (error: any) {
    console.error('[v0] Reserve stock error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/stock/reserve
 * 
 * Releases reserved stock when a requisition is rejected.
 */
export async function DELETE(req: Request) {
  const supabase = getAdmin()
  try {
    const body = await req.json()
    const { locationId, items } = body

    if (!locationId || !items || items.length === 0) {
      return NextResponse.json(
        { error: 'Missing required fields: locationId, items' },
        { status: 400 }
      )
    }

    for (const item of items) {
      const { chemical_id, quantity } = item
      if (!chemical_id || !quantity) continue

      const { data: stockRow } = await supabase
        .from('chemical_stock')
        .select('id, reserved_stock')
        .eq('chemical_id', chemical_id)
        .eq('location_id', locationId)
        .maybeSingle()

      if (stockRow) {
        const newReserved = Math.max(0, (stockRow.reserved_stock || 0) - quantity)
        await supabase
          .from('chemical_stock')
          .update({
            reserved_stock: newReserved,
            last_updated: new Date().toISOString()
          })
          .eq('id', stockRow.id)
      }
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('[v0] Release reserved stock error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}
