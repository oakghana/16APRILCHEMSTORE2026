import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Service-role client bypasses RLS — safe here because the route is server-only
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { header, items, userId } = body

    if (!header || !items || !userId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // 1. Count existing requisitions for numbering
    const { count } = await supabaseAdmin
      .from('chemical_requisitions')
      .select('id', { count: 'exact', head: true })

    const requisitionNumber = `QC-REQ-${String((count || 0) + 1).padStart(5, '0')}`

    // 2. Insert requisition header
    const { data: requisition, error: reqError } = await supabaseAdmin
      .from('chemical_requisitions')
      .insert({
        ...header,
        requisition_number: requisitionNumber,
        requested_by: userId,
        status: 'pending',
        requested_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (reqError) throw reqError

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
      requisition_id: requisition.id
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

async function insertApprovalStep(client: any, requisitionId: number, approverId: number, approvalType: string, stepOrder: number) {
  await client.from('approval_queue').insert({
    requisition_id: requisitionId,
    approver_id: approverId,
    approval_type: approvalType,
    step_order: stepOrder,
    status: 'pending',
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

    const isDistrictInitiator = ['District Staff', 'District Store Keeper', 'District Officer', 'Officer in Charge'].some(r => submitterRole.includes(r.split(' ').pop()!) || submitterRole === r)
    const isRegionalInitiator = ['Regional Staff', 'Regional Store Keeper', 'Regional Manager'].some(r => submitterRole === r)
    const isHOInitiator = ['Head Office Staff', 'Head Office Central Stores Keeper', 'Head Office Executive', 'Head Office Authority', 'Head Office Account Head'].some(r => submitterRole === r)

    if (isDistrictInitiator) {
      // Chain 1: Regional Manager (source region) → Regional SK → District Officer → District SK → HO Executive → HO Accounts Head → HO Central SK
      const regionId = await getRegionForLocation(client, locationId)
      const regionalLocationId = regionId ? await getRegionalLocationId(client, regionId) : null

      // Step 1 → Regional Manager
      const rmUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Manager', regionalLocationId)
        : await getUsersByRole(client, 'Regional Manager')
      for (const u of rmUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_manager', 1)

      // Step 2 → Regional Store Keeper
      const rskUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Store Keeper', regionalLocationId)
        : []
      for (const u of rskUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_storekeeper', 2)

      // Step 3 → District Officer
      const doUsers = await getUsersByRole(client, 'District Officer', locationId)
      for (const u of doUsers) await insertApprovalStep(client, requisitionId, u.id, 'district_officer', 3)

      // Step 4 → District Store Keeper
      const dskUsers = await getUsersByRole(client, 'District Store Keeper', locationId)
      for (const u of dskUsers) await insertApprovalStep(client, requisitionId, u.id, 'district_storekeeper', 4)

      // Steps 5-7 → HO chain
      const hoExUsers = await getUsersByRole(client, 'Head Office Executive')
      for (const u of hoExUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_executive', 5)
      const ahUsers = await getUsersByRole(client, 'Accounts Head')
      for (const u of ahUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_accounts_head', 6)
      const hoCskUsers = await getUsersByRole(client, 'Central Stores Keeper')
      for (const u of hoCskUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_central_storekeeper', 7)

    } else if (isRegionalInitiator) {
      // Chain 2: Regional Manager → Regional SK → HO Executive → HO Accounts Head → HO Central SK
      const regionId = await getRegionForLocation(client, locationId)
      const regionalLocationId = regionId ? await getRegionalLocationId(client, regionId) : null

      const rmUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Manager', regionalLocationId)
        : await getUsersByRole(client, 'Regional Manager')
      for (const u of rmUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_manager', 1)

      const rskUsers = regionalLocationId
        ? await getUsersByRole(client, 'Regional Store Keeper', regionalLocationId)
        : []
      for (const u of rskUsers) await insertApprovalStep(client, requisitionId, u.id, 'regional_storekeeper', 2)

      const hoExUsers = await getUsersByRole(client, 'Head Office Executive')
      for (const u of hoExUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_executive', 3)
      const ahUsers = await getUsersByRole(client, 'Accounts Head')
      for (const u of ahUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_accounts_head', 4)
      const hoCskUsers = await getUsersByRole(client, 'Central Stores Keeper')
      for (const u of hoCskUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_central_storekeeper', 5)

    } else {
      // Chain 3 (HO Initiator or unknown): HO Executive → HO Accounts Head → HO Central SK
      const hoExUsers = await getUsersByRole(client, 'Head Office Executive')
      for (const u of hoExUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_executive', 1)
      const ahUsers = await getUsersByRole(client, 'Accounts Head')
      for (const u of ahUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_accounts_head', 2)
      const hoCskUsers = await getUsersByRole(client, 'Central Stores Keeper')
      for (const u of hoCskUsers) await insertApprovalStep(client, requisitionId, u.id, 'ho_central_storekeeper', 3)
    }

  } catch (err) {
    console.error('[routeApprovals] Non-critical error:', err)
  }
}
