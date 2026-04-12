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

// Helper: find users by role name pattern and optional location
async function getUsersByRole(client: any, roleNamePattern: string, locationId?: number) {
  const { data: role } = await client
    .from('user_roles')
    .select('id')
    .ilike('name', `%${roleNamePattern}%`)
    .maybeSingle()
  if (!role) return []

  let query = client.from('qcc_users').select('id').eq('role_id', role.id).eq('active', true)
  if (locationId) query = query.eq('location_id', locationId)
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
    status: isPending ? 'pending' : 'waiting', // First approver is 'pending', rest are 'waiting'
  })
  // Also send notification to approver
  await client.from('notifications').insert({
    recipient_id: approverId,
    title: 'Requisition Awaiting Your Approval',
    message: `A chemical requisition requires your approval (${approvalType.replace(/_/g, ' ')}).`,
    notification_type_id: 'requisition_approval',
    severity: 'WARNING',
    data: { requisition_id: requisitionId },
  })
}

async function routeApprovals(client: any, requisitionId: number, locationId: number, submitterId: number) {
  try {
    // Look up the submitter's role to determine which approval chain to use
    const { data: submitterData } = await client
      .from('qcc_users')
      .select('role_id, user_roles(name)')
      .eq('id', submitterId)
      .maybeSingle()

    const submitterRole: string = submitterData?.user_roles?.name || ''

    const isDistrictInitiator = [
      'District Staff', 'District Store Keeper', 'District Officer', 'Officer in Charge', 'District User'
    ].some(r => submitterRole === r || submitterRole.toLowerCase().includes('district'))
    const isRegionalInitiator = [
      'Regional Staff', 'Regional Store Keeper', 'Regional Manager', 'Regional User'
    ].some(r => submitterRole === r || (submitterRole.toLowerCase().includes('regional') && !isDistrictInitiator))
    const isHOInitiator = ['Head Office Staff', 'Head Office Central Stores Keeper', 'Head Office Executive', 'Head Office Authority', 'Head Office Account Head'].some(r => submitterRole === r)

    if (isDistrictInitiator) {
      // Chain 1 (District): District Officer (same district) → District Store Keeper (same district) → Complete
      // District requisitions are self-contained — they do NOT escalate to Regional or Head Office
      
      // Step 1 → District Officer of the same district
      const doUsers = await getUsersByRole(client, 'District Officer', locationId)
      if (doUsers.length === 0) {
        // Fallback: search without location constraint if none found at exact location
        const doFallback = await getUsersByRole(client, 'District Officer')
        for (const u of doFallback) await insertApprovalStep(client, requisitionId, u.id, 'district_officer', 1, true) // true = pending
      } else {
        for (const u of doUsers) await insertApprovalStep(client, requisitionId, u.id, 'district_officer', 1, true) // true = pending
      }

      // Step 2 → District Store Keeper of the same district — issues chemicals and closes the requisition
      const dskUsers = await getUsersByRole(client, 'District Store Keeper', locationId)
      if (dskUsers.length === 0) {
        const dskFallback = await getUsersByRole(client, 'District Store Keeper')
        for (const u of dskFallback) await insertApprovalStep(client, requisitionId, u.id, 'district_storekeeper', 2, false) // false = waiting
      } else {
        for (const u of dskUsers) await insertApprovalStep(client, requisitionId, u.id, 'district_storekeeper', 2, false) // false = waiting
      }
      // No regional or HO chain — workflow ends at District Storekeeper issuance

    } else if (isRegionalInitiator) {
      // Chain 2 (Regional): Regional Manager (same region) → Regional Store Keeper (same region) → Complete
      // Regional requisitions are self-contained — they do NOT escalate to Head Office
      const regionId = await getRegionForLocation(client, locationId)
      const regionalLocationId = regionId ? await getRegionalLocationId(client, regionId) : null

      // Step 1 → Regional Manager of the same region
      const rmUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Manager', regionalLocationId)
        : await getUsersByRole(client, 'Regional Manager')
      for (const u of rmUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_manager', 1, true) // true = pending

      // Step 2 → Regional Store Keeper of the same region — issues the chemicals and closes the requisition
      const rskUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Store Keeper', regionalLocationId)
        : await getUsersByRole(client, 'Regional Store Keeper')
      for (const u of rskUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_storekeeper', 2, false) // false = waiting
      // No HO chain — workflow ends at Regional Storekeeper issuance

    } else {
      // Chain 3 (HO Initiator or unknown): HO Executive → HO Accounts Head → HO Central SK
      const hoExUsers = await getUsersByRole(client, 'Head Office Executive')
      for (const u of hoExUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_executive', 1, true) // true = pending
      const ahUsers = await getUsersByRole(client, 'Accounts Head')
      for (const u of ahUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_accounts_head', 2, false) // false = waiting
      const hoCskUsers = await getUsersByRole(client, 'Central Stores Keeper')
      for (const u of hoCskUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_central_storekeeper', 3, false) // false = waiting
    }

  } catch (err) {
    console.error('[routeApprovals] Non-critical error:', err)
  }
}
