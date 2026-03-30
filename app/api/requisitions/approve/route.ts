import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Service role client bypasses RLS
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
  try {
    const { requisitionId, approve, userId, roleName, remarks } = await request.json()

    if (!requisitionId || !userId || !roleName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const now = new Date().toISOString()

    // Build role-specific update data
    let updateData: Record<string, any> = {}

    if (roleName === 'Regional Manager') {
      updateData = {
        regional_manager_id: userId,
        regional_manager_approval: approve ? 'approved' : 'rejected',
        regional_manager_approved_at: now,
        regional_manager_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'Rejected'
    } else if (roleName === 'Regional Store Keeper') {
      updateData = {
        regional_store_keeper_id: userId,
        regional_store_keeper_approval: approve ? 'approved' : 'rejected',
        regional_store_keeper_approved_at: now,
        regional_store_keeper_remarks: remarks || null,
        status: approve ? 'Approved' : 'Rejected',
      }
    } else if (roleName === 'District Officer') {
      updateData = {
        district_officer_id: userId,
        district_officer_approval: approve ? 'approved' : 'rejected',
        district_officer_approved_at: now,
        district_officer_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'Rejected'
    } else if (roleName === 'District Store Keeper') {
      updateData = {
        district_store_keeper_id: userId,
        district_store_keeper_approval: approve ? 'approved' : 'rejected',
        district_store_keeper_approved_at: now,
        district_store_keeper_remarks: remarks || null,
        status: approve ? 'Approved' : 'Rejected',
      }
    } else if (roleName === 'Head Office Head of Department') {
      updateData = {
        hod_id: userId,
        hod_approval: approve ? 'approved' : 'rejected',
        hod_approved_at: now,
        hod_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'Rejected'
    } else if (roleName === 'Head Office Executive') {
      updateData = {
        executive_id: userId,
        executive_approval: approve ? 'approved' : 'rejected',
        executive_approved_at: now,
        executive_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'Rejected'
    } else if (roleName === 'Head Office Account Head') {
      updateData = {
        account_head_id: userId,
        account_head_approval: approve ? 'approved' : 'rejected',
        account_head_approved_at: now,
        account_head_remarks: remarks || null,
      }
      if (!approve) updateData.status = 'Rejected'
    } else if (roleName === 'Head Office Central Stores Keeper') {
      updateData = {
        central_store_keeper_id: userId,
        central_store_keeper_processed_at: now,
        central_store_keeper_remarks: remarks || null,
        status: approve ? 'Approved' : 'Rejected',
      }
    } else {
      // Fallback for unknown roles
      updateData = { status: approve ? 'Approved' : 'Rejected' }
    }

    console.log('[v0] Approving requisition:', { requisitionId, roleName, approve, updateData })

    // Update the requisition using service role (bypasses RLS)
    const { error: updateError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update(updateData)
      .eq('id', requisitionId)

    if (updateError) {
      console.error('[v0] Approval update error:', updateError)
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    console.log('[v0] Requisition approved successfully:', requisitionId)
    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[v0] Approval API error:', err)
    return NextResponse.json({ error: err.message || 'Failed to process approval' }, { status: 500 })
  }
}
