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
      transactionType,
      location_id,
      chemical_id,
      quantity_change,
      reference_id,
      reference_type,
      approval_required,
      approval_status,
      remarks,
      // Legacy parameters for backward compatibility
      from_location_id,
      to_location_id,
      quantity,
      transaction_type,
      requisition_id,
      requires_approval,
      approval_level,
    } = body

    // Support both new and legacy parameter names
    const locId = location_id || from_location_id
    const chemId = chemical_id
    const qty = quantity_change !== undefined ? quantity_change : -quantity
    const txType = transactionType || transaction_type || 'issuance'

    console.log('[v0] Stock deduction request:', {
      location_id: locId,
      chemical_id: chemId,
      quantity_change: qty,
      reference_id,
      approval_required,
      approval_status,
      remarks,
    })

    if (!chemId || !locId || qty === undefined) {
      return NextResponse.json(
        { error: 'Missing required fields: chemical_id, location_id (or from_location_id), quantity_change (or quantity)' },
        { status: 400 }
      )
    }

    // Check if approval is required but not yet given
    if (approval_required && approval_status !== 'approved') {
      console.log('[v0] Stock deduction pending approval for:', reference_id)
      return NextResponse.json(
        {
          message: 'Stock deduction pending approval',
          status: 'pending_approval',
          reference_id,
        },
        { status: 202 } // 202 Accepted
      )
    }

    // Get current stock
    const { data: currentStock, error: fetchError } = await supabaseAdmin
      .from('chemical_stock')
      .select('current_stock, minimum_level')
      .eq('chemical_id', chemId)
      .eq('location_id', locId)
      .single()

    if (fetchError) {
      console.warn('[v0] Stock record not found, creating new one:', fetchError)
      // Create stock record if doesn't exist
      const { error: createError } = await supabaseAdmin
        .from('chemical_stock')
        .insert([
          {
            location_id: locId,
            chemical_id: chemId,
            current_stock: Math.max(0, qty),
            minimum_level: 0,
            last_updated: new Date().toISOString(),
          },
        ])

      if (createError) {
        console.error('[v0] Error creating stock record:', createError)
        return NextResponse.json(
          { error: 'Failed to create stock record' },
          { status: 500 }
        )
      }

      console.log('[v0] New stock record created')
    }

    const oldStock = currentStock?.current_stock || 0
    const newStock = Math.max(0, oldStock + qty) // qty can be negative (deduction) or positive (receipt)

    console.log('[v0] Stock update calculation:', {
      old_stock: oldStock,
      quantity_change: qty,
      new_stock: newStock,
    })

    // Update stock
    const { error: updateError } = await supabaseAdmin
      .from('chemical_stock')
      .update({
        current_stock: newStock,
        last_updated: new Date().toISOString(),
      })
      .eq('chemical_id', chemId)
      .eq('location_id', locId)

    if (updateError) {
      console.error('[v0] Error updating stock:', updateError)
      return NextResponse.json(
        { error: 'Failed to update stock' },
        { status: 500 }
      )
    }

    console.log('[v0] Stock updated successfully:', { location_id: locId, old_stock: oldStock, new_stock: newStock })

    // Log the transaction in location_stock_logs
    const { error: logError } = await supabaseAdmin.from('location_stock_logs').insert([
      {
        location_id: locId,
        chemical_id: chemId,
        transaction_type: txType,
        reference_id: reference_id || requisition_id,
        reference_type: reference_type || transaction_type,
        quantity_change: qty,
        old_stock: oldStock,
        new_stock: newStock,
        approval_status: approval_status || (approval_required ? 'pending' : 'approved'),
        approval_required: approval_required || requires_approval || false,
        remarks,
        created_at: new Date().toISOString(),
      },
    ])

    if (logError) {
      console.warn('[v0] Warning: Failed to log transaction:', logError)
    }

    return NextResponse.json(
      {
        success: true,
        message: `Stock updated successfully`,
        old_stock: oldStock,
        new_stock: newStock,
        chemical_id: chemId,
        location_id: locId,
        quantity_change: qty,
        reference_id,
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[v0] Stock deduction error:', error)
    return NextResponse.json(
      { error: error.message || 'Stock operation failed' },
      { status: 500 }
    )
  }
}
