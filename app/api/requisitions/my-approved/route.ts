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
    const { userId, roleName } = await request.json()

    if (!userId || !roleName) {
      return NextResponse.json({ error: 'Missing userId or roleName' }, { status: 400 })
    }

    let query = supabaseAdmin
      .from('chemical_requisitions')
      .select(`
        *,
        requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, department, phone, employee_id, user_roles(name)),
        location:qcc_locations!chemical_requisitions_location_id_fkey(name, type, qcc_regions(name)),
        requisition_items(
          id, item_number, description, quantity_figures, quantity_words,
          unit_rate, amount_ghc, works_order_no, ledger_folio, stock_on_hand,
          chemical:chemicals!requisition_items_chemical_id_fkey(name, measurement_unit)
        )
      `)

    // Filter based on role - get requisitions this user has approved
    if (roleName === 'District Officer') {
      query = query.eq('district_officer_id', userId)
        .order('district_officer_approved_at', { ascending: false })
    } else if (roleName === 'Zonal Officer' || roleName === 'Zonal Head') {
      query = query.eq('zonal_officer_id', userId)
        .order('zonal_officer_approved_at', { ascending: false })
    } else if (roleName === 'District Store Keeper') {
      query = query.eq('district_store_keeper_id', userId)
        .order('district_store_keeper_approved_at', { ascending: false })
    } else if (roleName === 'Regional Manager') {
      query = query.eq('regional_manager_id', userId)
        .order('regional_manager_approved_at', { ascending: false })
    } else if (roleName === 'Regional Store Keeper') {
      query = query.eq('regional_store_keeper_id', userId)
        .order('regional_store_keeper_approved_at', { ascending: false })
    } else if (roleName === 'Head Office Executive') {
      query = query.eq('executive_id', userId)
        .order('executive_approved_at', { ascending: false })
    } else if (roleName === 'Head Office Account Head') {
      query = query.eq('account_head_id', userId)
        .order('account_head_approved_at', { ascending: false })
    } else if (roleName === 'Head Office Head of Department') {
      query = query.eq('hod_id', userId)
        .order('hod_approved_at', { ascending: false })
    } else {
      return NextResponse.json({ data: [] })
    }

    const { data, error } = await query

    if (error) {
      console.error('[v0] Error fetching my approved requests:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Transform data to include readable names
    const transformed = (data || []).map((r: any) => ({
      ...r,
      requester_name: r.requester?.full_name || 'Unknown',
      requester_role: r.requester?.user_roles?.name || 'Unknown',
      location_name: r.location?.name || 'Unknown',
      region_name: r.location?.qcc_regions?.name || 'Unknown',
      _source: 'chemical_requisitions',
    }))

    return NextResponse.json({ data: transformed })
  } catch (error: any) {
    console.error('[v0] My approved API error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
