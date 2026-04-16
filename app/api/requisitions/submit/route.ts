import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  formatDocumentNumber,
  formatTemporaryDocumentNumber,
  runWithConcurrentSaveGuard,
} from '@/lib/document-identifiers'

const inFlightRequisitionSaves = new Map<string, Promise<Response>>()

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const body = await req.json()
    const { header, items, userId } = body

    if (!header || !items || !userId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const saveKey = `${userId}:${header?.location_id || 'none'}:${JSON.stringify(items)}`

    return await runWithConcurrentSaveGuard(inFlightRequisitionSaves, saveKey, async () => {
      // 1. Resolve requester details once so requester identity is always server-driven.
      const { data: requester } = await supabaseAdmin
        .from('qcc_users')
        .select('id, full_name, name')
        .eq('id', userId)
        .maybeSingle()

      const requesterName = String(requester?.full_name || requester?.name || '').trim()
      const normalizedPurpose = header?.purpose === 'stock_replenish' ? 'immediate_use' : (header?.purpose || 'immediate_use')
      const temporaryReqNo = formatTemporaryDocumentNumber('REQ')

      // 2. Insert requisition header
      const { data: requisition, error: reqError } = await supabaseAdmin
        .from('chemical_requisitions')
        .insert({
          ...header,
          purpose: normalizedPurpose,
          requisition_number: temporaryReqNo,
          officer_name: header?.officer_name || requesterName || null,
          requested_by: userId,
          status: 'pending',
          requested_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (reqError) throw reqError

      const requisitionNumber = formatDocumentNumber('REQ', requisition.id)

      const { error: reqNumberUpdateError } = await supabaseAdmin
        .from('chemical_requisitions')
        .update({ requisition_number: requisitionNumber })
        .eq('id', requisition.id)

      if (reqNumberUpdateError) throw reqNumberUpdateError

      // 3. Insert items
      for (let i = 0; i < items.length; i++) {
        const { error: itemError } = await supabaseAdmin
          .from('requisition_items')
          .insert({
            requisition_id: requisition.id,
            item_number: i + 1,
            chemical_id: parseInt(items[i].chemical_id),
            quantity_figures: parseFloat(items[i].quantity),
            works_order_no: items[i].works_order_no || null,
            stock_on_hand: items[i].stock_on_hand ?? 0,
          })
        if (itemError) throw itemError
      }

      // 4. Route approvals via approval_queue — pass userId so we can look up submitter's role
      await routeApprovals(supabaseAdmin, requisition.id, header.location_id, userId)

      return NextResponse.json({
        success: true,
        requisition_number: requisitionNumber,
        requisition_id: requisition.id,
      })
    })
  } catch (error: any) {
    console.error('[requisitions/submit] Error:', error)
    return NextResponse.json({ error: error.message || 'Failed to submit requisition' }, { status: 500 })
  }
}

// Helper: find users by role name pattern with optional workflow scoping
async function getUsersByRole(
  client: any,
  roleNamePattern: string,
  options: {
    locationId?: number | null
    regionId?: number | null
    zoneId?: number | null
  } = {}
) {
  const { data: roles } = await client
    .from('user_roles')
    .select('id')
    .ilike('name', `%${roleNamePattern}%`)

  if (!roles?.length) return []

  const roleIds = roles.map((role: any) => role.id).filter(Boolean)
  let query = client
    .from('qcc_users')
    .select('id, department, location_id, region_id, zone_id')
    .in('role_id', roleIds)
    .eq('active', true)

  if (options.locationId) query = query.eq('location_id', options.locationId)
  if (options.regionId) query = query.eq('region_id', options.regionId)
  if (options.zoneId) query = query.eq('zone_id', options.zoneId)

  const { data } = await query
  return data || []
}

// Helper: find the region_id for a given district location
async function getRegionForLocation(client: any, locationId: number) {
  const { data } = await client
    .from('qcc_locations')
    .select('region_id')
    .eq('id', locationId)
    .maybeSingle()
  return data?.region_id || null
}

// Helper: find the regional office location for a region
async function getRegionalLocationId(client: any, regionId: number) {
  const { data } = await client
    .from('qcc_locations')
    .select('id')
    .eq('region_id', regionId)
    .in('type', ['regional', 'region'])
    .maybeSingle()
  return data?.id || null
}

async function insertApprovalStep(client: any, requisitionId: number, approverId: number, approvalType: string, stepOrder: number, isPending: boolean = false) {
  await client.from('approval_queue').insert({
    requisition_id: requisitionId,
    approver_id: approverId,
    approval_type: approvalType,
    status: isPending ? 'pending' : 'waiting',
  })

  await client.from('notifications').insert({
    recipient_id: approverId,
    title: 'Requisition Awaiting Your Approval',
    message: `A chemical requisition requires your approval (${approvalType.replace(/_/g, ' ')}).`,
    notification_type_id: 'requisition_approval',
    severity: 'WARNING',
    data: { requisition_id: requisitionId },
  })
}

function normalizeLocationType(locationType: unknown): 'district' | 'regional' | 'ho' {
  const normalized = String(locationType || '').trim().toLowerCase()

  if (normalized.includes('district') || normalized.includes('zonal') || normalized.includes('zone')) {
    return 'district'
  }
  if (normalized === 'region' || normalized.includes('regional')) {
    return 'regional'
  }
  return 'ho'
}

function dedupeUsers<T extends { id: number }>(users: T[]): T[] {
  return Array.from(new Map(users.map((user) => [user.id, user])).values())
}

async function routeApprovals(client: any, requisitionId: number, locationId: number, submitterId: number) {
  try {
    const { data: submitterData } = await client
      .from('qcc_users')
      .select('department, region_id, zone_id, user_roles(name), qcc_locations(type, region_id, zone_id)')
      .eq('id', submitterId)
      .maybeSingle()

    const submitterRole = String(submitterData?.user_roles?.name || '').trim()
    const submitterRoleLower = submitterRole.toLowerCase()
    const submitterDepartment = String(submitterData?.department || '').trim().toLowerCase()
    const locationType = normalizeLocationType(submitterData?.qcc_locations?.type)
    const regionId = submitterData?.region_id || submitterData?.qcc_locations?.region_id || await getRegionForLocation(client, locationId)
    const zoneId = submitterData?.zone_id || submitterData?.qcc_locations?.zone_id || null
    const needsHOD =
      !submitterDepartment.includes('account') &&
      !submitterDepartment.includes('finance') &&
      !submitterRoleLower.includes('central store')

    if (locationType === 'district') {
      const districtOfficers = await getUsersByRole(client, 'District Officer', { locationId })
      const fallbackDistrictOfficers = districtOfficers.length === 0 ? await getUsersByRole(client, 'District Officer') : []
      const zonalApprovers = zoneId
        ? await getUsersByRole(client, 'Zonal', { zoneId })
        : await getUsersByRole(client, 'Zonal', { locationId })

      const firstStageApprovers = dedupeUsers([
        ...(districtOfficers as any[]),
        ...(fallbackDistrictOfficers as any[]),
        ...(zonalApprovers as any[]),
      ])

      for (const approver of firstStageApprovers) {
        const approvalType = Number(approver.zone_id || 0) > 0 ? 'zonal_officer' : 'district_officer'
        await insertApprovalStep(client, requisitionId, approver.id, approvalType, 1, true)
      }
      return
    }

    if (locationType === 'regional') {
      const regionalManagers = regionId
        ? await getUsersByRole(client, 'Regional Manager', { regionId })
        : await getUsersByRole(client, 'Regional Manager', { locationId })
      const regionalStoreKeepers = regionId
        ? await getUsersByRole(client, 'Regional Store Keeper', { regionId })
        : await getUsersByRole(client, 'Regional Store Keeper', { locationId })

      for (const approver of dedupeUsers(regionalManagers as any[])) {
        await insertApprovalStep(client, requisitionId, approver.id, 'regional_manager', 1, true)
      }
      for (const approver of dedupeUsers(regionalStoreKeepers as any[])) {
        await insertApprovalStep(client, requisitionId, approver.id, 'regional_storekeeper', 2, false)
      }
      return
    }

    if (needsHOD) {
      const hodUsers = await getUsersByRole(client, 'Head Office Head of Department')
      const matchingHods = (hodUsers as any[]).filter((approver) => {
        if (!submitterDepartment) return true
        return String(approver.department || '').trim().toLowerCase() === submitterDepartment
      })

      for (const approver of dedupeUsers((matchingHods.length > 0 ? matchingHods : (hodUsers as any[])) as any[])) {
        await insertApprovalStep(client, requisitionId, approver.id, 'hod', 1, true)
      }
    }

    const executiveStepOrder = needsHOD ? 2 : 1
    const accountHeadStepOrder = executiveStepOrder + 1
    const centralKeeperStepOrder = accountHeadStepOrder + 1

    const hoExecutives = await getUsersByRole(client, 'Head Office Executive')
    for (const approver of dedupeUsers(hoExecutives as any[])) {
      await insertApprovalStep(client, requisitionId, approver.id, 'executive', executiveStepOrder, !needsHOD)
    }

    const accountHeads = await getUsersByRole(client, 'Account Head')
    for (const approver of dedupeUsers(accountHeads as any[])) {
      await insertApprovalStep(client, requisitionId, approver.id, 'account_head', accountHeadStepOrder, false)
    }

    const centralStoreKeepers = await getUsersByRole(client, 'Central Store')
    for (const approver of dedupeUsers(centralStoreKeepers as any[])) {
      await insertApprovalStep(client, requisitionId, approver.id, 'central_store_keeper', centralKeeperStepOrder, false)
    }
  } catch (err) {
    console.error('[routeApprovals] Non-critical error:', err)
  }
}
