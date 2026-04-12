import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * PUT /api/requisitions/edit
 * Allows requesters to edit their pending requisitions.
 * Requisitions can only be edited when status === 'pending' (before any approval queue entries exist).
 */
export async function PUT(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  
  try {
    const body = await req.json()
    const { requisition_id, items, purpose, notes, edited_by_id } = body
    const normalizedPurpose = purpose === 'stock_replenish' ? 'immediate_use' : (purpose || 'immediate_use')

    if (!requisition_id || !items || !edited_by_id) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    console.log('[v0] Edit requisition request:', { requisition_id, edited_by_id, itemCount: items.length })

    // 1. Verify the requisition exists and belongs to the requester
    const { data: requisition, error: reqError } = await supabaseAdmin
      .from('chemical_requisitions')
      .select('id, requisition_number, status, requested_by')
      .eq('id', requisition_id)
      .single()

    if (reqError || !requisition) {
      console.log('[v0] Requisition not found:', requisition_id)
      return NextResponse.json({ error: 'Requisition not found' }, { status: 404 })
    }

    // 2. Verify the requester is the one who created it
    if (requisition.requested_by !== edited_by_id) {
      console.log('[v0] User is not the requester - permission denied')
      return NextResponse.json({ error: 'You can only edit your own requisitions' }, { status: 403 })
    }

    // 3. Verify the requisition is still "pending" (no approvals started)
    if (requisition.status !== 'pending') {
      console.log('[v0] Requisition status is not pending:', requisition.status)
      return NextResponse.json({
        error: `This requisition cannot be edited. Status: ${requisition.status}. Only pending requisitions can be edited.`
      }, { status: 409 })
    }

    // 4. Double-check no approval_queue entries exist (safety measure)
    const { data: approvals, error: approvalCheckError } = await supabaseAdmin
      .from('approval_queue')
      .select('id')
      .eq('requisition_id', requisition_id)
      .limit(1)

    if (approvals && approvals.length > 0) {
      console.log('[v0] Approval chain already started for requisition:', requisition_id)
      return NextResponse.json({
        error: 'This requisition has already entered the approval process and cannot be edited'
      }, { status: 409 })
    }

    // 5. Update the requisition header (purpose, notes)
    const { error: headerError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update({
        purpose: normalizedPurpose,
        notes: notes || '',
        updated_at: new Date().toISOString(),
      })
      .eq('id', requisition_id)

    if (headerError) {
      console.error('[v0] Error updating requisition header:', headerError)
      throw headerError
    }

    console.log('[v0] Requisition header updated')

    // 6. Delete old items and insert new ones
    const { error: deleteError } = await supabaseAdmin
      .from('requisition_items')
      .delete()
      .eq('requisition_id', requisition_id)

    if (deleteError) {
      console.error('[v0] Error deleting old items:', deleteError)
      throw deleteError
    }

    console.log('[v0] Old requisition items deleted')

    // 7. Insert new items
    const newItems = items.map((item: any, index: number) => ({
      requisition_id,
      item_number: index + 1,
      chemical_id: parseInt(item.chemical_id),
      quantity_figures: parseFloat(item.quantity),
      works_order_no: item.works_order_no || null,
      stock_on_hand: item.stock_on_hand ?? 0,
    }))

    const { error: insertError } = await supabaseAdmin
      .from('requisition_items')
      .insert(newItems)

    if (insertError) {
      console.error('[v0] Error inserting new items:', insertError)
      throw insertError
    }

    console.log('[v0] New requisition items inserted:', newItems.length)

    // 8. Log the edit in audit trail
    await supabaseAdmin
      .from('audit_logs')
      .insert({
        table_name: 'chemical_requisitions',
        action: 'UPDATE',
        record_id: requisition_id,
        user_id: edited_by_id,
        description: `Requisition edited before approval: ${items.length} items, purpose: ${normalizedPurpose}`,
        new_values: { items, purpose: normalizedPurpose, notes },
        created_at: new Date().toISOString(),
      })
      .catch(err => console.error('[v0] Audit log error:', err))

    console.log('[v0] Requisition edit completed successfully')

    return NextResponse.json({
      success: true,
      message: 'Requisition updated successfully',
      requisition_number: requisition.requisition_number,
      items_count: items.length,
    })

  } catch (error: any) {
    console.error('[v0] Edit requisition error:', error)
    return NextResponse.json({
      error: error.message || 'Failed to update requisition'
    }, { status: 500 })
  }
}
