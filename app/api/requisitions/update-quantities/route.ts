import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const {
      requisitionId,
      updatedItems,
      remarks,
      approverRole,
      approverId,
    } = await req.json()

    console.log('[v0] update-quantities API called:', {
      requisitionId,
      itemCount: updatedItems?.length,
      approverRole,
      timestamp: new Date().toISOString(),
    })

    if (!requisitionId || !updatedItems || !Array.isArray(updatedItems)) {
      return NextResponse.json(
        { error: 'Missing required fields: requisitionId, updatedItems' },
        { status: 400 }
      )
    }

    // Begin transaction - update all requisition_items
    for (const item of updatedItems) {
      // Validate the item has required fields
      if (!item.id) {
        console.error('[v0] Item missing id:', item)
        return NextResponse.json(
          { error: 'Item is missing id field' },
          { status: 400 }
        )
      }

      const { error: updateError, data: updateData } = await supabaseAdmin
        .from('requisition_items')
        .update({
          quantity_figures: parseFloat(String(item.current_quantity)) || 0,
        })
        .eq('id', item.id)
        .select()

      if (updateError) {
        console.error('[v0] Error updating item:', {
          itemId: item.id,
          errorCode: updateError.code,
          errorMessage: updateError.message,
        })
        return NextResponse.json(
          { error: `Failed to update item ${item.item_number || item.id}: ${updateError.message}` },
          { status: 400 }
        )
      }
    }

    // Update the requisition with a note about the quantity adjustment
    const { data: requisition } = await supabaseAdmin
      .from('chemical_requisitions')
      .select('notes')
      .eq('id', requisitionId)
      .single()

    const existingNotes = requisition?.notes || ''
    const timestamp = new Date().toLocaleString('en-GB')
    const adjustmentNote = `[${timestamp}] ${approverRole} adjusted quantities before approval${remarks ? ': ' + remarks : ''}`
    const updatedNotes =
      existingNotes + (existingNotes ? '\n' : '') + adjustmentNote

    const { error: requisitionError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update({
        notes: updatedNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', requisitionId)

    if (requisitionError) {
      console.error('[v0] Error updating requisition notes:', requisitionError)
      return NextResponse.json(
        { error: 'Failed to update requisition notes' },
        { status: 400 }
      )
    }

    // Create an audit log entry if audit_logs table exists
    await supabaseAdmin
      .from('audit_logs')
      .insert({
        user_id: approverId,
        table_name: 'chemical_requisitions',
        record_id: requisitionId,
        action: 'UPDATE',
        description: `${approverRole} adjusted chemical quantities before approval`,
        new_values: {
          items_count: updatedItems.length,
          adjustment_remarks: remarks,
        },
        created_at: new Date().toISOString(),
      })
    console.log('[v0] Quantities updated successfully for requisition:', requisitionId)

    return NextResponse.json({
      success: true,
      message: 'Quantities updated successfully',
    })
  } catch (error) {
    console.error('[v0] Error in update-quantities:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to update quantities',
      },
      { status: 500 }
    )
  }
}
