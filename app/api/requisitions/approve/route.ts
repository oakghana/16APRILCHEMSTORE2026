import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { requisitionId, approve, userId, roleName, remarks } = await request.json()

    if (!requisitionId || !userId || !roleName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const now = new Date().toISOString()

    // Build role-specific update data
    let updateData: Record<string, any> = {}

    // Based on actual database schema - only use columns that exist
    // Columns available: *_id (integer), *_approved_at (timestamp), *_remarks (text)
    // NO *_approval text columns exist!

    if (roleName === 'Regional Manager') {
      // Regional Manager is the FINAL approver for regional requisitions.
      // Setting status = 'approved' immediately makes it available for RSK issuance.
      updateData = {
        regional_manager_id: userId,
        regional_manager_approved_at: now,
        regional_manager_remarks: remarks || null,
        status: approve ? 'approved' : 'rejected',
      }
    } else if (roleName === 'Regional Store Keeper') {
      // RSK is the issuance step — marks the requisition as fully issued (inactive)
      updateData = {
        regional_store_keeper_id: userId,
        regional_store_keeper_approved_at: now,
        regional_store_keeper_remarks: remarks || null,
        status: approve ? 'inactive' : 'rejected',
      }
    } else if (roleName === 'District Officer') {
      // District Officer is the FINAL approver for district requisitions.
      // Setting status = 'approved' immediately makes it available for DSK issuance.
      updateData = {
        district_officer_id: userId,
        district_officer_approved_at: now,
        district_officer_remarks: remarks || null,
        status: approve ? 'approved' : 'rejected',
      }
    } else if (roleName === 'District Store Keeper') {
      // DSK is the issuance step — marks the requisition as fully issued (inactive)
      updateData = {
        district_store_keeper_id: userId,
        district_store_keeper_approved_at: now,
        district_store_keeper_remarks: remarks || null,
        status: approve ? 'inactive' : 'rejected',
      }
    } else if (roleName === 'Head Office Head of Department') {
      updateData = {
        hod_id: userId,
        hod_approved_at: now,
        hod_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'rejected'
    } else if (roleName === 'Head Office Executive') {
      // executive_id, executive_approved_at, executive_remarks exist
      updateData = {
        executive_id: userId,
        executive_approved_at: now,
        executive_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'rejected'
    } else if (roleName === 'Head Office Account Head') {
      // Account Head is the final approver before Central Store Keeper issues
      // Set status to 'approved' so Central Store Keeper can see it for issuance
      updateData = {
        account_head_id: userId,
        account_head_approved_at: now,
        account_head_remarks: remarks || null,
        status: approve ? 'approved' : 'rejected',
      }
    } else if (roleName === 'Head Office Central Stores Keeper') {
      // Note: there's no central_store_keeper columns in the schema
      // Using status field for final approval
      updateData = {
        status: approve ? 'issued' : 'rejected',
      }
    } else {
      // Fallback for unknown roles
      updateData = { status: approve ? 'approved' : 'rejected' }
    }

    // Update the requisition using service role (bypasses RLS)
    const { data: requisition, error: updateError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update(updateData)
      .eq('id', requisitionId)
      .select('requested_by, requisition_number, department, officer_name')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    // Insert in-app notification for the requester
    if (requisition?.requested_by) {
      const notifTitle = approve
        ? `Requisition ${requisition.requisition_number} Approved`
        : `Requisition ${requisition.requisition_number} Rejected`
      const notifDesc = approve
        ? `Your ${requisition.department} requisition has been approved by ${roleName}. ${
            updateData.status === 'approved' ? 'Ready for issuance.' : 'Awaiting further approval.'
          }`
        : `Your requisition was rejected by ${roleName}. ${remarks ? `Reason: ${remarks}` : ''}`

      await supabaseAdmin
        .from('authorization_notifications')
        .insert({
          user_id: requisition.requested_by,
          title: notifTitle,
          description: notifDesc,
          type: approve ? 'approval' : 'rejection',
          related_request_id: requisitionId,
          action_url: '/dashboard?tab=my-approved',
          read: false,
        })
        .catch(() => null) // Non-blocking — don't fail the approval if notification insert fails
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process approval' }, { status: 500 })
  }
}
