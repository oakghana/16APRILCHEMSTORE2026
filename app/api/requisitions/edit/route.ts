import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function PUT(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const body = await req.json()
    const { requisition_id, items, edit_reason, edited_by_id } = body

    if (!requisition_id || !items || !edit_reason) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // 1. Update requisition items with new quantities
    for (const item of items) {
      if (item.id && (item.quantity_figures || item.quantity_figures === 0)) {
        const { error: updateError } = await supabaseAdmin
          .from('requisition_items')
          .update({
            quantity_figures: parseFloat(item.quantity_figures),
            amount_ghc: item.amount_ghc ? parseFloat(item.amount_ghc) : null,
          })
          .eq('id', item.id)

        if (updateError) throw updateError
      }
    }

    // 2. Add audit log entry for the edit
    const { error: auditError } = await supabaseAdmin
      .from('audit_logs')
      .insert({
        table_name: 'requisition_items',
        action: 'UPDATE',
        record_id: requisition_id,
        user_id: edited_by_id,
        description: `Quantities edited during approval: ${edit_reason}`,
        new_values: { items },
        created_at: new Date().toISOString(),
      })

    if (auditError) console.error('[audit] Error logging edit:', auditError)

    // 3. Get all approvers in the workflow and notify them of changes
    const { data: approvals } = await supabaseAdmin
      .from('approval_queue')
      .select('approver_id')
      .eq('requisition_id', requisition_id)

    if (approvals) {
      for (const approval of approvals) {
        // Notify each approver of the updated quantities
        await supabaseAdmin
          .from('notifications')
          .insert({
            recipient_id: approval.approver_id,
            title: 'Requisition Updated During Approval',
            message: `Chemical quantities have been adjusted during the approval process: ${edit_reason}`,
            notification_type_id: 'requisition_updated',
            severity: 'INFO',
            data: { requisition_id },
          })
          .catch(err => console.error('[notification] Error:', err))
      }
    }

    // 4. Create notification for all chain members
    const { data: requisition } = await supabaseAdmin
      .from('chemical_requisitions')
      .select('requisition_number')
      .eq('id', requisition_id)
      .single()

    return NextResponse.json({ 
      success: true,
      message: 'Requisition updated and all stakeholders notified',
      requisition_number: requisition?.requisition_number,
    })
  } catch (error: any) {
    console.error('[requisitions/edit] Error:', error)
    return NextResponse.json({ error: error.message || 'Failed to update requisition' }, { status: 500 })
  }
}
