import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

// Admin-only endpoint to auto-approve ALL pending batch inspections
export async function POST(req: Request) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const body = await req.json()
    const { adminUserId, adminNotes } = body

    if (!adminUserId) {
      return NextResponse.json({ error: 'Admin user ID is required' }, { status: 400 })
    }

    // Verify the caller is actually an Admin — never trust client-supplied role
    const { data: callerProfile, error: callerErr } = await supabaseAdmin
      .from('qcc_users')
      .select('id, is_deactivated, status, user_roles(name)')
      .eq('id', adminUserId)
      .single()

    if (callerErr || !callerProfile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const isDeactivated = callerProfile.is_deactivated === true || callerProfile.status === 'inactive'
    if (isDeactivated) {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const callerRole = (callerProfile.user_roles as any)?.name || ''
    if (callerRole !== 'Admin') {
      return NextResponse.json({ error: 'Admin role required for auto-approval' }, { status: 403 })
    }

    const now = new Date().toISOString()
    const results = {
      inspectionRequestsUpdated: 0,
      inspectionBatchesUpdated: 0,
      confirmationsCreated: 0,
      errors: [] as string[]
    }

    // 1. Get all pending inspection requests
    const { data: pendingRequests, error: reqErr } = await supabaseAdmin
      .from('inspection_requests')
      .select('id, status, location_id')
      .in('status', ['scheduled', 'pending', 'in_progress'])

    if (reqErr) {
      console.error('[v0] Error fetching pending requests:', reqErr)
      results.errors.push('Failed to fetch pending inspection requests')
    }

    // 2. For each pending request, create all department confirmations
    const DEPARTMENTS = ['audit', 'procurement', 'security', 'user_department', 'ho_storekeeper']

    for (const request of pendingRequests || []) {
      try {
        // Check existing confirmations
        const { data: existingConfs } = await supabaseAdmin
          .from('inspection_confirmations')
          .select('department')
          .eq('inspection_id', request.id)

        const existingDepts = new Set(existingConfs?.map(c => c.department) || [])

        // Create missing confirmations
        for (const dept of DEPARTMENTS) {
          if (!existingDepts.has(dept)) {
            const { error: confErr } = await supabaseAdmin
              .from('inspection_confirmations')
              .insert({
                inspection_id: request.id,
                department: dept,
                confirmed_by: adminUserId,
                confirmed_at: now,
                remarks: adminNotes || 'Auto-approved by Admin',
                digital_signature: `ADMIN-AUTO-${adminUserId}-${Date.now()}`
              })

            if (!confErr) {
              results.confirmationsCreated++
            }
          }
        }

        // Update inspection request status to completed
        const { error: reqUpdateErr } = await supabaseAdmin
          .from('inspection_requests')
          .update({ 
            status: 'completed',
            updated_at: now,
            notes: `Auto-approved by Admin (ID: ${adminUserId}) at ${now}. ${adminNotes || ''}`
          })
          .eq('id', request.id)

        if (!reqUpdateErr) {
          results.inspectionRequestsUpdated++
        }

        // Unlock all batches for this inspection
        const { data: batches } = await supabaseAdmin
          .from('inspection_batches')
          .select('id')
          .eq('inspection_id', request.id)

        for (const batch of batches || []) {
          const { error: batchErr } = await supabaseAdmin
            .from('inspection_batches')
            .update({
              is_locked: false,
              individual_inspection_status: 'completed',
              research_approval_status: 'approved',
              research_approved_by: adminUserId,
              research_approved_at: now,
              unlocked_at: now
            })
            .eq('id', batch.id)

          if (!batchErr) {
            results.inspectionBatchesUpdated++
          }
        }
      } catch (err) {
        results.errors.push(`Error processing request ${request.id}: ${err}`)
      }
    }

    // 3. Also update chemical_batch_inspections table (legacy table)
    const { data: legacyBatches, error: legacyErr } = await supabaseAdmin
      .from('chemical_batch_inspections')
      .select('id')
      .or('inspection_status.is.null,inspection_status.neq.Completed')

    if (!legacyErr && legacyBatches) {
      for (const batch of legacyBatches) {
        await supabaseAdmin
          .from('chemical_batch_inspections')
          .update({
            inspection_status: 'Completed',
            quality_rating: 5,
            remarks: `Auto-approved by Admin (ID: ${adminUserId}). ${adminNotes || ''}`,
            inspected_by: adminUserId,
            inspected_at: now,
            updated_at: now
          })
          .eq('id', batch.id)

        results.inspectionBatchesUpdated++
      }
    }

    // 4. Update inspection_batches that are still locked but not linked to requests
    const { data: lockedBatches } = await supabaseAdmin
      .from('inspection_batches')
      .select('id')
      .eq('is_locked', true)

    for (const batch of lockedBatches || []) {
      await supabaseAdmin
        .from('inspection_batches')
        .update({
          is_locked: false,
          individual_inspection_status: 'completed',
          research_approval_status: 'approved',
          research_approved_by: adminUserId,
          research_approved_at: now,
          unlocked_at: now
        })
        .eq('id', batch.id)

      results.inspectionBatchesUpdated++
    }

    // 5. Log this admin action
    await supabaseAdmin
      .from('audit_logs')
      .insert({
        user_id: adminUserId,
        action: 'AUTO_APPROVE_ALL_BATCH_INSPECTIONS',
        table_name: 'inspection_batches',
        description: `Admin auto-approved all pending batch inspections. Results: ${JSON.stringify(results)}`,
        new_values: results,
        created_at: now
      })

    return NextResponse.json({
      success: true,
      message: 'All pending batch inspections have been auto-approved',
      results
    })

  } catch (err) {
    console.error('[v0] Auto-approve error:', err)
    return NextResponse.json(
      { error: 'Failed to auto-approve batch inspections', details: String(err) },
      { status: 500 }
    )
  }
}
