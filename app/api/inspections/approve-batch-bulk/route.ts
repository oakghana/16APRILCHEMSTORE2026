import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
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

    // Get all batches and filter on server
    const { data: allBatches, error: fetchError } = await supabase
      .from('chemical_batch_inspections')
      .select('id, batch_number, chemical_id, inspection_status')
      .order('created_at', { ascending: false })

    if (fetchError) {
      throw fetchError
    }

    // Filter batches - only approve those NOT 'Completed' and NOT 'Rejected'
    const pendingBatches = (allBatches || []).filter((batch: any) => 
      batch.inspection_status !== 'Completed' && batch.inspection_status !== 'Rejected'
    )

    if (!pendingBatches || pendingBatches.length === 0) {
      return NextResponse.json({
        success: true,
        approved_count: 0,
        message: 'No pending batches to approve'
      })
    }

    const now = new Date().toISOString()
    let approvedCount = 0
    let failedCount = 0

    // Approve all pending batches by ID
    if (pendingBatches.length > 0) {
      const batchIds = pendingBatches.map((b: any) => b.id)
      
      const { error: approveError } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed'
        })
        .in('id', batchIds)

      if (approveError) {
        console.error('[v0] Error bulk approving batches:', approveError)
        throw approveError
      }
    }

    approvedCount = pendingBatches.length

    // Bulk update chemical_issuance_approval_status for all approved batches
    const statusUpdates = pendingBatches.map((batch: any) => ({
      batch_number: batch.batch_number,
      chemical_id: batch.chemical_id,
      research_approval_status: 'approved',
      can_be_issued: true
    }))

    if (statusUpdates.length > 0) {
      const { error: statusError } = await supabase
        .from('chemical_issuance_approval_status')
        .upsert(statusUpdates, {
          onConflict: 'batch_number'
        })

      if (statusError) {
        console.error('[v0] Error updating issuance status:', statusError)
        // Don't fail if this errors - approvals still succeeded
      }
    }

    // Log the bulk action in audit_logs
    await supabase.from('audit_logs').insert({
      user_id: user.id,
      user_email: user.email,
      action: 'bulk_batch_approved',
      table_name: 'inspection_batches',
      description: `Admin bulk approved ${approvedCount} batches for issuance`,
      new_values: {
        batches_approved: approvedCount,
        research_approval_status: 'approved',
        can_be_issued: true
      },
      created_at: now
    })

    return NextResponse.json({
      success: true,
      approved_count: approvedCount,
      failed_count: failedCount,
      message: `Successfully approved ${approvedCount} batches. All chemicals marked as approved for issuance.`
    })
  } catch (err: any) {
    console.error('[v0] approve-batch-bulk error:', err)
    return NextResponse.json(
      { error: err.message || 'Failed to approve batches' },
      { status: 500 }
    )
  }
}
