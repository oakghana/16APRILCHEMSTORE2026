import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * Requisition Approval API
 * 
 * Correct workflow per spec:
 * 
 * 1. HEAD OFFICE WORKFLOW:
 *    Requester → HOD → HO Executive → HO Account Head → Central Store Keeper (issues)
 *    Statuses: pending → hod_approved → ho_approved → account_approved → issued
 * 
 * 2. REGIONAL WORKFLOW:
 *    Requester → Regional Manager → Regional Store Keeper (issues)
 *    Statuses: pending → regional_approved → issued
 * 
 * 3. DISTRICT/ZONAL WORKFLOW:
 *    Requester → District Officer/Zonal Head (approves AND issues)
 *    Statuses: pending → issued (District Officer handles both approval and issuance)
 */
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
    let nextStatus = approve ? 'pending' : 'rejected'

    // Based on actual database schema and new workflow
    switch (roleName) {
      case 'District Officer':
        // District Officer approves AND issues at district level
        // Per spec: District Officer handles all storekeeping functions
        // When District Officer approves, it's FINAL - mark as issued
        console.log('[v0] District Officer approving - setting status to issued (final)')
        updateData = {
          district_officer_id: userId,
          district_officer_approved_at: now,
          district_officer_remarks: remarks || null,
          status: approve ? 'issued' : 'rejected',
        }
        break

      case 'Zonal Officer':
      case 'Zonal Head':
        // Zonal Head approves AND issues at zonal/district level
        // Per spec: "District Officer/Zonal Head" handles approval AND issuance
        // When Zonal Officer/Head approves, it's FINAL - mark as issued
        console.log('[v0] Zonal Officer/Head approving - setting status to issued (final)')
        updateData = {
          zonal_officer_id: userId,
          zonal_officer_approved_at: now,
          zonal_officer_remarks: remarks || null,
          zonal_officer_approval: approve ? 'approved' : 'rejected',
          status: approve ? 'issued' : 'rejected',
        }
        break

      case 'Regional Manager':
        // Regional Manager approves at regional level
        // Next step: HO Executive
        console.log('[v0] Regional Manager approving - setting status to regional_approved')
        updateData = {
          regional_manager_id: userId,
          regional_manager_approved_at: now,
          regional_manager_remarks: remarks || null,
          status: approve ? 'regional_approved' : 'rejected',
        }
        break

      case 'Regional Store Keeper':
        // RSK is the FINAL step for regional workflow — marks as issued
        // RSK issues the chemicals, which closes the requisition
        updateData = {
          regional_store_keeper_id: userId,
          regional_store_keeper_approved_at: now,
          regional_store_keeper_remarks: remarks || null,
          regional_store_keeper_approval: approve ? 'approved' : 'rejected',
          status: approve ? 'issued' : 'rejected',
        }
        break

      case 'Head Office Head of Department':
        // HOD approves at department level (HO workflow)
        // Next step: HO Executive (and Account Head also needs to approve)
        // Set status to 'hod_approved' so HO Executive can see it
        updateData = {
          hod_id: userId,
          hod_approved_at: now,
          hod_remarks: remarks || null,
          hod_approval: 'approved',
          status: approve ? 'hod_approved' : 'rejected',
        }
        break

      case 'Head Office Executive':
        // HO Executive approves - update status to ho_approved so Account Head can see it
        updateData = {
          executive_id: userId,
          executive_approved_at: now,
          executive_remarks: remarks || null,
          executive_approval: 'approved',
          status: approve ? 'ho_approved' : 'rejected',
        }
        break

      case 'Head Office Account Head':
        // Account Head is the final financial approver for HO requisitions
        // When Account Head approves, mark as account_approved for HO Central SK
        updateData = {
          account_head_id: userId,
          account_head_approved_at: now,
          account_head_remarks: remarks || null,
          account_head_approval: 'approved',
          status: approve ? 'account_approved' : 'rejected',
        }
        break

      case 'Head Office Central Stores Keeper':
        // HO Central SK issues the chemicals - FINAL step for ALL workflows
        // This completes the requisition
        updateData = {
          status: approve ? 'issued' : 'rejected',
        }
        break

      case 'Staff':
        // Staff/Storekeeper issues chemicals at their location
        // When staff issues, mark as issued
        updateData = {
          status: approve ? 'issued' : 'rejected',
        }
        break

      default:
        // Admin or unknown role - direct approval
        updateData = { status: approve ? 'approved' : 'rejected' }
    }

    // Update the requisition using service role (bypasses RLS)
    console.log('[v0] Updating requisition', requisitionId, 'with role:', roleName, 'updateData:', updateData)
    
    const { data: requisition, error: updateError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update(updateData)
      .eq('id', requisitionId)
      .select('*')
      .single()

    if (updateError) {
      console.error('[v0] Update error:', updateError)
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }
    
    console.log('[v0] Updated requisition status:', requisition?.status, 'for role:', roleName)

    // Reserve stock when requisition reaches account_approved or issued status
    // This is the final approval stage before issuance
    let shouldReserveStock = false
    if (approve && (updateData.status === 'account_approved' || updateData.status === 'issued')) {
      shouldReserveStock = true
    }

    // Reserve stock when requisition is fully approved (before issuance)
    // This ensures approvers see true available stock for decision-making
    if (approve && shouldReserveStock) {
      try {
        // Get requisition items to reserve
        const { data: items } = await supabaseAdmin
          .from('requisition_items')
          .select('chemical_id, quantity_figures')
          .eq('requisition_id', requisitionId)

        if (items && items.length > 0) {
          const locationId = requisition.location_id || requisition.target_store_id

          for (const item of items) {
            if (!item.chemical_id || !item.quantity_figures) continue

            // Get current stock and add to reserved_stock
            const { data: stockRow } = await supabaseAdmin
              .from('chemical_stock')
              .select('id, reserved_stock')
              .eq('chemical_id', item.chemical_id)
              .eq('location_id', locationId)
              .maybeSingle()

            if (stockRow) {
              const newReserved = (stockRow.reserved_stock || 0) + item.quantity_figures
              await supabaseAdmin
                .from('chemical_stock')
                .update({
                  reserved_stock: newReserved,
                  last_updated: now
                })
                .eq('id', stockRow.id)
              
              console.log(`[v0] Reserved ${item.quantity_figures} of chemical ${item.chemical_id} at location ${locationId}`)
            }
          }
        }
      } catch (reserveErr) {
        console.error('[v0] Error reserving stock:', reserveErr)
        // Don't fail the approval if reserve fails - just log it
      }
    }

    // Insert in-app notification for the requester — non-blocking, never throw
    if (requisition?.requested_by) {
      const statusText = updateData.status || 'processed'
      const notifTitle = approve
        ? `Requisition ${requisition.requisition_number} - ${roleName} Approved`
        : `Requisition ${requisition.requisition_number} Rejected`
      
      let notifDesc = ''
      if (approve) {
        if (statusText === 'issued') {
          notifDesc = `Your ${requisition.department} requisition has been issued by ${roleName}. Collection is ready.`
        } else {
          notifDesc = `Your ${requisition.department} requisition has been approved by ${roleName}. Awaiting next approval stage.`
        }
      } else {
        notifDesc = `Your requisition was rejected by ${roleName}. ${remarks ? `Reason: ${remarks}` : ''}`
      }

      // Fire-and-forget notification — never let this fail the approval
      supabaseAdmin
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
        .then(() => null)
        .catch(() => null)

      // Also notify the next approver in the chain — fire-and-forget
      if (approve && statusText !== 'issued' && statusText !== 'rejected') {
        notifyNextApprover(supabaseAdmin, requisitionId, statusText, requisition).catch(() => null)
      }
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process approval' }, { status: 500 })
  }
}

/**
 * Notify the next approver in the workflow chain
 */
async function notifyNextApprover(
  supabase: any, 
  requisitionId: number, 
  currentStatus: string,
  requisition: any
) {
  // Map status to next approver role based on correct workflow:
  // - HO: HOD → HO Executive → Account Head → Central SK
  // - Regional: Regional Manager → Regional Store Keeper
  // - District: District Officer (issues directly, no next step)
  const statusToNextRole: Record<string, string> = {
    'hod_approved': 'Head Office Executive',
    'ho_approved': 'Head Office Account Head',
    'account_approved': 'Head Office Central Stores Keeper',
    'regional_approved': 'Regional Store Keeper',
  }

  const nextRole = statusToNextRole[currentStatus]
  if (!nextRole) return

  // Find users with the next approver role
  const { data: approvers } = await supabase
    .from('qcc_users')
    .select('id, user_roles!inner(name)')
    .eq('user_roles.name', nextRole)
    .eq('active', true)
    .limit(10)

  if (!approvers?.length) return

  // Create notifications for all potential approvers
  const notifications = approvers.map((approver: any) => ({
    user_id: approver.id,
    title: `Requisition ${requisition.requisition_number} Awaiting Your Approval`,
    description: `A ${requisition.department} requisition from ${requisition.officer_name || 'a staff member'} requires your approval.`,
    type: 'inspection_pending',
    related_request_id: requisitionId,
    action_url: '/dashboard?tab=approvals',
    read: false,
  }))

  await supabase
    .from('authorization_notifications')
    .insert(notifications)
    .catch(() => null)
}
