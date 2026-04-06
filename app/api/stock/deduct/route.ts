import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

// Initialize Supabase client with service role for direct stock updates
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      chemical_id,
      from_location_id,
      to_location_id,
      quantity,
      transaction_type, // 'allocation', 'issuance', 'transfer'
      requisition_id,
      requires_approval,
      approval_level,
    } = body

    console.log('[v0] Stock deduction request:', {
      chemical_id,
      from_location_id,
      to_location_id,
      quantity,
      transaction_type,
      requires_approval,
    })

    if (!chemical_id || !from_location_id || !quantity) {
      return NextResponse.json(
        { error: 'Missing required fields: chemical_id, from_location_id, quantity' },
        { status: 400 }
      )
    }

    // Check current stock at source location
    const { data: currentStock, error: fetchError } = await supabaseAdmin
      .from('chemical_stock')
      .select('current_stock, reserved_stock, approval_stock')
      .eq('chemical_id', chemical_id)
      .eq('location_id', from_location_id)
      .single()

    if (fetchError || !currentStock) {
      console.error('[v0] Stock not found:', fetchError)
      return NextResponse.json(
        { error: 'Chemical stock not found at source location' },
        { status: 404 }
      )
    }

    console.log('[v0] Current stock at location:', currentStock)

    // Check if sufficient stock is available
    const available = (currentStock.current_stock || 0) - (currentStock.reserved_stock || 0)
    if (available < quantity) {
      return NextResponse.json(
        {
          error: `Insufficient stock. Available: ${available}, Requested: ${quantity}`,
          available,
          required: quantity,
        },
        { status: 400 }
      )
    }

    // If approval is required, check if it's already approved
    if (requires_approval && approval_level) {
      const { data: approval } = await supabaseAdmin
        .from('authorization_approvals')
        .select('status')
        .eq('request_id', requisition_id)
        .eq('approval_level', approval_level)
        .single()

      if (!approval || approval.status !== 'approved') {
        console.log('[v0] Approval required but not yet approved')
        return NextResponse.json(
          {
            error: 'Approval required before stock deduction',
            status: 'pending_approval',
            approval_level,
          },
          { status: 202 } // 202 Accepted but not processed
        )
      }
    }

    // Update source location stock (deduct)
    const newStock = (currentStock.current_stock || 0) - quantity
    const { error: updateError } = await supabaseAdmin
      .from('chemical_stock')
      .update({
        current_stock: newStock,
        last_updated: new Date().toISOString(),
      })
      .eq('chemical_id', chemical_id)
      .eq('location_id', from_location_id)

    if (updateError) {
      console.error('[v0] Error updating source stock:', updateError)
      return NextResponse.json(
        { error: 'Failed to deduct stock from source location' },
        { status: 500 }
      )
    }

    console.log('[v0] Source stock updated. New balance:', newStock)

    // If to_location_id is provided, add stock to destination
    if (to_location_id && to_location_id !== from_location_id) {
      const { data: destStock } = await supabaseAdmin
        .from('chemical_stock')
        .select('current_stock')
        .eq('chemical_id', chemical_id)
        .eq('location_id', to_location_id)
        .single()

      const destNewStock = (destStock?.current_stock || 0) + quantity

      const { error: destError } = await supabaseAdmin
        .from('chemical_stock')
        .update({
          current_stock: destNewStock,
          last_updated: new Date().toISOString(),
        })
        .eq('chemical_id', chemical_id)
        .eq('location_id', to_location_id)

      if (destError) {
        console.error('[v0] Error updating destination stock:', destError)
        // Don't fail here - stock was already deducted from source
      }

      console.log('[v0] Destination stock updated. New balance:', destNewStock)
    }

    // Log the transaction
    const { error: logError } = await supabaseAdmin.from('location_stock_logs').insert({
      chemical_id,
      location_id: from_location_id,
      change_type: transaction_type,
      quantity_change: -quantity,
      opening_stock: currentStock.current_stock,
      closing_stock: newStock,
      transaction_reference: requisition_id,
      created_at: new Date().toISOString(),
    })

    if (logError) {
      console.warn('[v0] Warning: Failed to log transaction:', logError)
    }

    return NextResponse.json(
      {
        success: true,
        message: `Stock deducted successfully. ${quantity} units removed from location ${from_location_id}`,
        old_stock: currentStock.current_stock,
        new_stock: newStock,
        chemical_id,
        from_location_id,
        to_location_id,
        quantity,
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[v0] Stock deduction error:', error)
    return NextResponse.json(
      { error: error.message || 'Stock deduction failed' },
      { status: 500 }
    )
  }
}
