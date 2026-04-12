import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isAdminRole, isRegionalManagerRole } from '@/lib/role-utils'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: Request) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { userId } = await req.json()

    const actingUserId = Number(userId)

    if (!actingUserId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 })
    }

    const { data: actor, error: actorError } = await supabaseAdmin
      .from('qcc_users')
      .select('id, status, is_deactivated, region_id, user_roles(name)')
      .eq('id', actingUserId)
      .maybeSingle()

    if (actorError || !actor) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const actorInactive = actor.is_deactivated === true || actor.status === 'inactive' || actor.status === 'deactivated'
    if (actorInactive) {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const actorRoleName = String((actor.user_roles as any)?.name || '')
    if (!isAdminRole(actorRoleName) && !isRegionalManagerRole(actorRoleName)) {
      return NextResponse.json({ error: 'Regional Manager access required' }, { status: 403 })
    }

    console.log('[v0] Fetching restock requests for RM userId:', userId)

    // Fetch restock requests where the user is the regional_manager_id and status is pending.
    // Keep selects relationship-safe and resolve region names in a second query.
    const query = supabaseAdmin
      .from('stock_restock_requests')
      .select(`
        *,
        requesting_officer:requesting_officer_id(full_name),
        requesting_location:requesting_location_id(name, type, region_id),
        chemical:chemical_id(name, measurement_unit)
      `)
      .eq('regional_manager_id', actingUserId)
      .eq('regional_status', 'pending')
      .order('created_at', { ascending: false })

    const { data: restockRequests, error } = await query

    console.log('[v0] Restock requests query result:', { count: restockRequests?.length, error: error?.message })

    if (error) {
      console.error('[v0] Error fetching pending restock requests:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const regionIds = Array.from(
      new Set(
        (restockRequests || [])
          .map((row: any) => Number(row?.requesting_location?.region_id || 0))
          .filter((id: number) => id > 0)
      )
    )

    let regionNameById = new Map<number, string>()
    if (regionIds.length > 0) {
      const { data: regions, error: regionError } = await supabaseAdmin
        .from('qcc_regions')
        .select('id, name')
        .in('id', regionIds)

      if (regionError) {
        console.error('[v0] Error fetching region names for restock requests:', regionError)
      } else {
        regionNameById = new Map((regions || []).map((region: any) => [Number(region.id), String(region.name || 'Unknown')]))
      }
    }

    // Transform the data to match frontend expectations
    const transformed = (restockRequests || []).map((r: any) => ({
      ...r,
      id: r.id,
      type: 'restock_request',
      request_type: 'restock_request',
      requester_name: r.requesting_officer?.full_name || 'Unknown',
      requester_role: 'District Officer', // We know restock requests come from district
      location_name: r.requesting_location?.name || 'Unknown',
      location_type: r.requesting_location?.type || '',
      region_name: regionNameById.get(Number(r.requesting_location?.region_id || 0)) || 'Unknown',
      requester_location_id: r.requesting_location_id,
      chemical_name: r.chemical?.name || 'Unknown',
      status: r.regional_status || 'pending',
      regional_status: r.regional_status,
      ho_status: r.ho_status,
      created_at: r.created_at,
      current_stage: 'Regional Manager Review',
      next_approver: 'Regional Manager',
      approval_notes: r.regional_notes || '',
    }))

    console.log('[v0] Transformed', transformed.length, 'restock requests')

    return NextResponse.json({ restock_requests: transformed })
  } catch (err: any) {
    console.error('[v0] Error in pending-for-rm:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
