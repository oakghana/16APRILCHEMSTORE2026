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

    if (!requisitionId || !updatedItems || !Array.isArray(updatedItems)) {
      return NextResponse.json(
        { error: 'Missing required fields: requisitionId, updatedItems' },
        { status: 400 }
      )
    }

    // Begin transaction - update all requisition_items
    for (const item of updatedItems) {
      const { error: updateError } = await supabaseAdmin
        .from('requisition_items')
        .update({
          quantity_figures: item.current_quantity,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)

      if (updateError) {
        console.error('Error updating item:', updateError)
        return NextResponse.json(
          { error: `Failed to update item ${item.item_number}` },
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
    const adjustmentNote = `[${timestamp}] ${approverRole} adjusted quantities: ${remarks || 'No remarks provided'}`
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
      console.error('Error updating requisition notes:', requisitionError)
      return NextResponse.json(
        { error: 'Failed to update requisition notes' },
        { status: 400 }
      )
    }

    // Create an audit log entry
    await supabaseAdmin.from('audit_logs').insert({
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

    return NextResponse.json({
      success: true,
      message: 'Quantities updated successfully',
    })
  } catch (error) {
    console.error('Error in update-requisition-quantities:', error)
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
