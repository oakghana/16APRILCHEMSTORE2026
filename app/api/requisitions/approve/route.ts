import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  isAdminRole,
  isCentralKeeperRole,
  isDistrictOfficerRole,
  isHeadOfficeAccountHeadRole,
  isHeadOfficeExecutiveRole,
  isHeadOfficeHodRole,
  isRegionalManagerRole,
  isRegionalStoreKeeperRole,
  isZonalRole,
} from '@/lib/role-utils'
import { buildApprovalStockSummary } from '@/utils/approval-stock-guard'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

function toNumber(value: unknown): number | null {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function isHeadOfficeLocation(requisition: any): boolean {
  const locationType = String(requisition?.qcc_locations?.type || '').toLowerCase()
  return locationType.includes('head office') || toNumber(requisition?.location_id) === 1
}

function normalizeRequisitionLocationType(requisition: any): 'district' | 'regional' | 'ho' {
  const locationType = String(requisition?.qcc_locations?.type || requisition?.location_type || '').trim().toLowerCase()

  if (locationType.includes('district') || locationType.includes('zonal') || locationType.includes('zone')) {
    return 'district'
  }
  if (locationType === 'region' || locationType.includes('regional')) {
    return 'regional'
  }
  return 'ho'
}

function isDistrictOrZonalLocation(requisition: any): boolean {
  return normalizeRequisitionLocationType(requisition) === 'district'
}

function isRegionalLocation(requisition: any): boolean {
  return normalizeRequisitionLocationType(requisition) === 'regional'
}

async function validateApprovalStock(supabaseAdmin: any, requisitionId: number, requisition: any) {
  const sourceLocationId = toNumber(requisition?.target_store_id || requisition?.location_id)
  if (!sourceLocationId) {
    return { approvalBlocked: false, blockReason: null }
  }

  const { data: items, error: itemsError } = await supabaseAdmin
    .from('requisition_items')
    .select('chemical_id, quantity_figures')
    .eq('requisition_id', requisitionId)

  if (itemsError) {
    throw new Error(itemsError.message)
  }

  const validItems = (items || []).filter((item: any) => item.chemical_id)
  if (!validItems.length) {
    return { approvalBlocked: false, blockReason: null }
  }

  const chemicalIds = [...new Set(validItems.map((item: any) => Number(item.chemical_id)).filter(Boolean))]
  const { data: stockRows, error: stockError } = await supabaseAdmin
    .from('chemical_stock')
    .select('chemical_id, current_stock, reserved_stock')
    .eq('location_id', sourceLocationId)
    .in('chemical_id', chemicalIds)

  if (stockError) {
    throw new Error(stockError.message)
  }

  const stockMap = new Map((stockRows || []).map((row: any) => [Number(row.chemical_id), row]))
  const stockSummary = buildApprovalStockSummary(
    validItems.map((item: any) => {
      const stockRow = stockMap.get(Number(item.chemical_id))
      return {
        chemical_id: item.chemical_id,
        current_stock: Number(stockRow?.current_stock || 0),
        reserved_stock: Number(stockRow?.reserved_stock || 0),
        pending_requisitions: 0,
        pending_transfers: 0,
        requested_quantity: Number(item.quantity_figures || 0),
      }
    })
  )

  return stockSummary
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { requisitionId, approve, userId, roleName, remarks } = await request.json()

    if (!requisitionId || !userId || !roleName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const approverId = toNumber(userId)
    if (!approverId) {
      return NextResponse.json({ error: 'Invalid approver user ID' }, { status: 400 })
    }

    const now = new Date().toISOString()

    const { data: approver, error: approverError } = await supabaseAdmin
      .from('qcc_users')
      .select('id, full_name, department, location_id, region_id, zone_id, status, is_deactivated, user_roles(name), qcc_locations(region_id, zone_id, type)')
      .eq('id', approverId)
      .maybeSingle()

    if (approverError || !approver) {
      return NextResponse.json({ error: 'Approver not found' }, { status: 404 })
    }

    const approverInactive = approver.is_deactivated === true || approver.status === 'inactive' || approver.status === 'deactivated'
    if (approverInactive) {
      return NextResponse.json({ error: 'Approver account is deactivated' }, { status: 403 })
    }

    const verifiedRoleName = String((approver.user_roles as any)?.name || roleName || '')
    const approverRegionId = toNumber((approver as any).region_id || (approver as any).qcc_locations?.region_id)
    const approverZoneId = toNumber((approver as any).zone_id || (approver as any).qcc_locations?.zone_id)
    const approverLocationId = toNumber(approver.location_id)

    const { data: requisition, error: requisitionError } = await supabaseAdmin
      .from('chemical_requisitions')
      .select('id, requisition_number, department, officer_name, requested_by, status, location_id, target_store_id, qcc_locations!chemical_requisitions_location_id_fkey(id, name, type, region_id, zone_id)')
      .eq('id', requisitionId)
      .maybeSingle()

    if (requisitionError || !requisition) {
      return NextResponse.json({ error: 'Requisition not found' }, { status: 404 })
    }

    if (toNumber(requisition.requested_by) === approverId) {
      return NextResponse.json({ error: 'You cannot approve your own requisition' }, { status: 403 })
    }

    const requisitionRegionId = toNumber((requisition as any).qcc_locations?.region_id)
    const requisitionZoneId = toNumber((requisition as any).qcc_locations?.zone_id)
    const requisitionLocationId = toNumber(requisition.location_id)
    const sameDepartment =
      !approver.department ||
      !requisition.department ||
      String(approver.department).trim().toLowerCase() === String(requisition.department).trim().toLowerCase()

    const canApprove = (() => {
      if (isAdminRole(verifiedRoleName)) return true

      if (isDistrictOfficerRole(verifiedRoleName)) {
        return requisition.status === 'pending' && isDistrictOrZonalLocation(requisition) && approverLocationId === requisitionLocationId
      }

      if (isZonalRole(verifiedRoleName)) {
        if (requisition.status !== 'pending' || !isDistrictOrZonalLocation(requisition)) return false
        if (approverZoneId && requisitionZoneId) return approverZoneId === requisitionZoneId
        return approverLocationId === requisitionLocationId
      }

      if (isRegionalManagerRole(verifiedRoleName)) {
        return requisition.status === 'pending' && !!approverRegionId && approverRegionId === requisitionRegionId && (isDistrictOrZonalLocation(requisition) || isRegionalLocation(requisition))
      }

      if (isRegionalStoreKeeperRole(verifiedRoleName)) {
        return requisition.status === 'regional_approved' && isRegionalLocation(requisition) && approverLocationId === requisitionLocationId
      }

      if (isHeadOfficeHodRole(verifiedRoleName)) {
        return requisition.status === 'pending' && isHeadOfficeLocation(requisition) && sameDepartment
      }

      if (isHeadOfficeExecutiveRole(verifiedRoleName)) {
        return requisition.status === 'hod_approved' && isHeadOfficeLocation(requisition)
      }

      if (isHeadOfficeAccountHeadRole(verifiedRoleName)) {
        return requisition.status === 'ho_approved' && isHeadOfficeLocation(requisition)
      }

      if (isCentralKeeperRole(verifiedRoleName)) {
        return requisition.status === 'account_approved' && isHeadOfficeLocation(requisition)
      }

      return false
    })()

    if (!canApprove) {
      return NextResponse.json({ error: 'You are not authorized to approve this requisition' }, { status: 403 })
    }

    if (approve) {
      const stockValidation = await validateApprovalStock(supabaseAdmin, requisitionId, requisition)
      if (stockValidation.approvalBlocked) {
        return NextResponse.json(
          { error: stockValidation.blockReason || 'Approval blocked because physical stock is unavailable.' },
          { status: 400 }
        )
      }
    }

    let updateData: Record<string, any>

    if (isDistrictOfficerRole(verifiedRoleName)) {
      updateData = {
        district_officer_id: approverId,
        district_officer_approved_at: now,
        district_officer_remarks: remarks || null,
        district_officer_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'district_approved' : 'rejected',
      }
    } else if (isZonalRole(verifiedRoleName)) {
      updateData = {
        zonal_officer_id: approverId,
        zonal_officer_approved_at: now,
        zonal_officer_remarks: remarks || null,
        zonal_officer_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'zonal_approved' : 'rejected',
      }
    } else if (isRegionalManagerRole(verifiedRoleName)) {
      updateData = {
        regional_manager_id: approverId,
        regional_manager_approved_at: now,
        regional_manager_remarks: remarks || null,
        regional_manager_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'regional_approved' : 'rejected',
      }
    } else if (isRegionalStoreKeeperRole(verifiedRoleName)) {
      updateData = {
        regional_store_keeper_id: approverId,
        regional_store_keeper_approved_at: now,
        regional_store_keeper_remarks: remarks || null,
        regional_store_keeper_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'issued' : 'rejected',
      }
    } else if (isHeadOfficeHodRole(verifiedRoleName)) {
      updateData = {
        hod_id: approverId,
        hod_approved_at: now,
        hod_remarks: remarks || null,
        hod_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'hod_approved' : 'rejected',
      }
    } else if (isHeadOfficeExecutiveRole(verifiedRoleName)) {
      updateData = {
        executive_id: approverId,
        executive_approved_at: now,
        executive_remarks: remarks || null,
        executive_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'ho_approved' : 'rejected',
      }
    } else if (isHeadOfficeAccountHeadRole(verifiedRoleName)) {
      updateData = {
        account_head_id: approverId,
        account_head_approved_at: now,
        account_head_remarks: remarks || null,
        account_head_approval: approve ? 'approved' : 'rejected',
        status: approve ? 'account_approved' : 'rejected',
      }
    } else if (isCentralKeeperRole(verifiedRoleName)) {
      updateData = {
        status: approve ? 'issued' : 'rejected',
      }
    } else {
      updateData = {
        status: approve ? 'approved' : 'rejected',
      }
    }

    console.log('[v0] Updating requisition', requisitionId, 'with role:', verifiedRoleName, 'updateData:', updateData)

    const { data: updatedRequisition, error: updateError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update(updateData)
      .eq('id', requisitionId)
      .select('*')
      .single()

    if (updateError) {
      console.error('[v0] Update error:', updateError)
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    const shouldReserveStock = approve && (updateData.status === 'account_approved' || updateData.status === 'issued')

    if (shouldReserveStock) {
      try {
        const { data: items } = await supabaseAdmin
          .from('requisition_items')
          .select('chemical_id, quantity_figures')
          .eq('requisition_id', requisitionId)

        if (items && items.length > 0) {
          const locationId = updatedRequisition.location_id || updatedRequisition.target_store_id

          for (const item of items) {
            if (!item.chemical_id || !item.quantity_figures) continue

            const { data: stockRow } = await supabaseAdmin
              .from('chemical_stock')
              .select('id, reserved_stock')
              .eq('chemical_id', item.chemical_id)
              .eq('location_id', locationId)
              .maybeSingle()

            if (!stockRow) continue

            const newReserved = (stockRow.reserved_stock || 0) + item.quantity_figures
            await supabaseAdmin
              .from('chemical_stock')
              .update({
                reserved_stock: newReserved,
                last_updated: now,
              })
              .eq('id', stockRow.id)
          }
        }
      } catch (reserveErr) {
        console.error('[v0] Error reserving stock:', reserveErr)
      }
    }

    if (updatedRequisition?.requested_by) {
      const statusText = updateData.status || 'processed'
      const notifTitle = approve
        ? `Requisition ${updatedRequisition.requisition_number} - ${verifiedRoleName} Approved`
        : `Requisition ${updatedRequisition.requisition_number} Rejected`

      let notifDesc = ''
      if (approve) {
        if (statusText === 'issued') {
          notifDesc = `Your ${updatedRequisition.department} requisition has been issued by ${verifiedRoleName}. Collection is ready.`
        } else {
          notifDesc = `Your ${updatedRequisition.department} requisition has been approved by ${verifiedRoleName}. Awaiting next approval stage.`
        }
      } else {
        notifDesc = `Your requisition was rejected by ${verifiedRoleName}. ${remarks ? `Reason: ${remarks}` : ''}`
      }

      const { error: requesterNotifError } = await supabaseAdmin
        .from('authorization_notifications')
        .insert({
          user_id: updatedRequisition.requested_by,
          title: notifTitle,
          description: notifDesc,
          type: approve ? 'approval' : 'rejection',
          related_request_id: requisitionId,
          action_url: '/dashboard?tab=my-approved',
          read: false,
        })

      if (requesterNotifError) {
        console.warn('[v0] requester notification insert failed:', requesterNotifError.message)
      }

      if (approve && statusText !== 'issued' && statusText !== 'rejected') {
        notifyNextApprover(supabaseAdmin, requisitionId, statusText, {
          ...updatedRequisition,
          department: requisition.department,
          officer_name: requisition.officer_name,
          location_id: requisition.location_id,
          qcc_locations: (requisition as any).qcc_locations,
        }).catch(() => null)
      }
    }

    const { error: auditLogError } = await supabaseAdmin
      .from('audit_logs')
      .insert({
        action: approve ? 'REQUISITION_APPROVED' : 'REQUISITION_REJECTED',
        table_name: 'chemical_requisitions',
        record_id: requisitionId,
        user_id: approverId,
        description: `${verifiedRoleName} ${approve ? 'approved' : 'rejected'} requisition ${updatedRequisition?.requisition_number || requisitionId}`,
        new_values: {
          status: updateData.status,
          role: verifiedRoleName,
          remarks: remarks || null,
        },
        created_at: now,
      })

    if (auditLogError) {
      console.warn('[v0] audit log insert failed:', auditLogError.message)
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to process approval' }, { status: 500 })
  }
}

async function notifyNextApprover(
  supabase: any,
  requisitionId: number,
  currentStatus: string,
  requisition: any
) {
  const locationType = normalizeRequisitionLocationType(requisition)
  const normalizedStatus = String(currentStatus || '').toLowerCase()

  let targetRoles: string[] = []

  if (locationType === 'district') {
    if (['district_approved', 'zonal_approved', 'regional_approved'].includes(normalizedStatus)) {
      targetRoles = ['District Officer', 'Zonal Officer', 'Zonal Head']
    }
  } else if (locationType === 'regional') {
    if (normalizedStatus === 'regional_approved') {
      targetRoles = ['Regional Store Keeper']
    }
  } else {
    const statusToNextRoles: Record<string, string[]> = {
      hod_approved: ['Head Office Executive'],
      ho_approved: ['Head Office Account Head'],
      account_approved: ['Head Office Central Stores Keeper'],
    }
    targetRoles = statusToNextRoles[normalizedStatus] || []
  }

  if (!targetRoles.length) return

  const requisitionLocationId = toNumber(requisition.location_id)
  const requisitionRegionId = toNumber(requisition.region_id || requisition?.qcc_locations?.region_id)
  const requisitionZoneId = toNumber(requisition.zone_id || requisition?.qcc_locations?.zone_id)

  const { data: approvers } = await supabase
    .from('qcc_users')
    .select('id, location_id, region_id, zone_id, department, status, is_deactivated, user_roles!inner(name)')
    .eq('status', 'active')
    .eq('is_deactivated', false)
    .limit(50)

  if (!approvers?.length) return

  const scopedApprovers = approvers.filter((approver: any) => {
    const approverRole = String((approver.user_roles as any)?.name || '')
    if (!targetRoles.includes(approverRole)) return false

    if (approverRole === 'Regional Store Keeper') {
      return toNumber(approver.location_id) === requisitionLocationId || (!!requisitionRegionId && toNumber(approver.region_id) === requisitionRegionId)
    }

    if (approverRole === 'District Officer') {
      return toNumber(approver.location_id) === requisitionLocationId
    }

    if (approverRole === 'Zonal Officer' || approverRole === 'Zonal Head') {
      if (requisitionZoneId) return toNumber(approver.zone_id) === requisitionZoneId
      return toNumber(approver.location_id) === requisitionLocationId
    }

    if (approverRole === 'Head Office Account Head' && requisition.department) {
      return true
    }

    return true
  })

  if (!scopedApprovers.length) return

  const notifications = scopedApprovers.map((approver: any) => ({
    user_id: approver.id,
    title: `Requisition ${requisition.requisition_number} Awaiting Your Action`,
    description: `A ${requisition.department} requisition from ${requisition.officer_name || 'a staff member'} requires your next workflow action.`,
    type: 'inspection_pending',
    related_request_id: requisitionId,
    action_url: '/dashboard?tab=approvals',
    read: false,
  }))

  const { error: nextApproverNotifError } = await supabase
    .from('authorization_notifications')
    .insert(notifications)

  if (nextApproverNotifError) {
    console.warn('[v0] next approver notifications insert failed:', nextApproverNotifError.message)
  }
}
