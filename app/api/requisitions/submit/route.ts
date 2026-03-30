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

    // 4. Route approvals via approval_queue
    await routeApprovals(supabaseAdmin, requisition.id, header.location_id)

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

async function routeApprovals(client: any, requisitionId: number, locationId: number) {
  try {
    const { data: locData } = await client
      .from('qcc_locations')
      .select('type')
      .eq('id', locationId)
      .maybeSingle()

    const locType = locData?.type || ''
    const isHO = locType === 'head_office' || locType === 'central' || locType === 'ho'

    if (!isHO) {
      // District/Region: Regional Store Keeper → HO Executive
      const { data: rskRole } = await client
        .from('user_roles')
        .select('id')
        .ilike('name', '%Regional Store Keeper%')
        .maybeSingle()

      if (rskRole) {
        const { data: rskUser } = await client
          .from('qcc_users')
          .select('id')
          .eq('role_id', rskRole.id)
          .eq('location_id', locationId)
          .maybeSingle()

        if (rskUser) {
          await client.from('approval_queue').insert({
            requisition_id: requisitionId,
            approver_id: rskUser.id,
            approval_type: 'regional_storekeeper',
            status: 'pending',
          })
        }
      }
    }

    // All paths: HO Executive approval
    const { data: hoExRole } = await client
      .from('user_roles')
      .select('id')
      .ilike('name', '%Executive%')
      .maybeSingle()

    if (hoExRole) {
      const { data: hoExUser } = await client
        .from('qcc_users')
        .select('id')
        .eq('role_id', hoExRole.id)
        .maybeSingle()

      if (hoExUser) {
        await client.from('approval_queue').insert({
          requisition_id: requisitionId,
          approver_id: hoExUser.id,
          approval_type: 'executive',
          status: 'pending',
        })
      }
    }

    // Account Head final approval
    const { data: ahRole } = await client
      .from('user_roles')
      .select('id')
      .ilike('name', '%Account Head%')
      .maybeSingle()

    if (ahRole) {
      const { data: ahUser } = await client
        .from('qcc_users')
        .select('id')
        .eq('role_id', ahRole.id)
        .maybeSingle()

      if (ahUser) {
        await client.from('approval_queue').insert({
          requisition_id: requisitionId,
          approver_id: ahUser.id,
          approval_type: 'account_head',
          status: 'pending',
        })
      }
    }
  } catch (err) {
    console.error('[routeApprovals] Non-critical error:', err)
  }
}
