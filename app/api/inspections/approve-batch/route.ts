import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const { batch_id } = await req.json()
    if (!batch_id) {
      return NextResponse.json({ error: 'Missing batch_id' }, { status: 400 })
    }

    const supabase = createClient()

    // Get current user
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verify user is admin
    const { data: userRole } = await supabase
      .from('qcc_users')
      .select('role_id')
      .eq('id', user.id)
      .maybeSingle()

    const { data: roleData } = await supabase
      .from('user_roles')
      .select('name')
      .eq('id', userRole?.role_id)
      .maybeSingle()

    if (roleData?.name !== 'Admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    // Get batch details
    const { data: batch, error: batchError } = await supabase
      .from('inspection_batches')
      .select('id, batch_number, chemical_id, location_id, inspection_id')
      .eq('id', batch_id)
      .maybeSingle()

    if (batchError || !batch) {
      return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
    }

    const now = new Date().toISOString()

    // Approve the batch - update research_approval_status to 'approved'
    const { error: approveError } = await supabase
      .from('inspection_batches')
      .update({
        research_approval_status: 'approved',
        research_approved_by: user.id,
        research_approved_at: now,
        individual_inspection_status: 'completed',
        is_locked: false
      })
      .eq('id', batch_id)

    if (approveError) {
      console.error('[v0] Error approving batch:', approveError)
      throw approveError
    }

    // Update chemical_issuance_approval_status to mark chemical as approved for use
    const { error: statusError } = await supabase
      .from('chemical_issuance_approval_status')
      .upsert({
        batch_id: batch.id,
        batch_number: batch.batch_number,
        chemical_id: batch.chemical_id,
        location_id: batch.location_id,
        research_approval_status: 'approved',
        can_be_issued: true
      }, {
        onConflict: 'batch_id'
      })

    if (statusError) {
      console.error('[v0] Error updating issuance status:', statusError)
      // Don't fail if this errors - approval still succeeded
    }

    // Update legacy chemical_batch_inspections table if exists
    try {
      await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'approved'
        })
        .eq('batch_number', batch.batch_number)
        .eq('chemical_id', batch.chemical_id)
    } catch (legacyErr) {
      console.error('[v0] Error updating legacy table:', legacyErr)
    }

    // Log the action in audit_logs
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      user_email: user.email,
      action: 'batch_approved',
      table_name: 'inspection_batches',
      record_id: batch.id,
      description: `Admin approved batch ${batch.batch_number} for chemical ${batch.chemical_id}`,
      new_values: {
        research_approval_status: 'approved',
        can_be_issued: true
      },
      created_at: now
    })

    return NextResponse.json({
      success: true,
      batch_id: batch.id,
      batch_number: batch.batch_number,
      message: 'Batch approved successfully. Chemicals marked as approved for issuance.'
    })
  } catch (err: any) {
    console.error('[v0] approve-batch error:', err)
    return NextResponse.json(
      { error: err.message || 'Failed to approve batch' },
      { status: 500 }
    )
  }
}
