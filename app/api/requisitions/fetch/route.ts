import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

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
    const { roleName, userId, locationId, department } = await req.json()

    if (!roleName || !userId) {
      return NextResponse.json({ error: 'Missing roleName or userId' }, { status: 400 })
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
          chemical_id,
          chemical:chemicals!requisition_items_chemical_id_fkey(id, name, measurement_unit)
        )
      `)
      .order('created_at', { ascending: false })

    if (roleName === 'Regional Manager') {
      // Regional Manager sees their location's requisitions that have NOT yet been RM-approved
      query = query
        .eq('location_id', locationId)
        .is('regional_manager_id', null)
        .neq('status', 'rejected')

    } else if (roleName === 'Regional Store Keeper') {
      // Regional SK sees RM-approved requisitions at their location.
      // Exclude 'issued' (voucher generated, awaiting confirmation) and 'inactive' (fully done).
      query = query
        .eq('location_id', locationId)
        .not('regional_manager_id', 'is', null)
        .is('regional_store_keeper_id', null)
        .in('status', ['approved'])

    } else if (roleName === 'District Officer') {
      // District Officer sees their district's requisitions awaiting DO approval
      query = query
        .eq('location_id', locationId)
        .is('district_officer_id', null)
        .neq('status', 'rejected')

    } else if (roleName === 'District Store Keeper') {
      // District SK sees DO-approved requisitions at their location.
      // Exclude 'issued' (voucher generated, awaiting confirmation) and 'inactive' (fully done).
      query = query
        .eq('location_id', locationId)
        .not('district_officer_id', 'is', null)
        .is('district_store_keeper_id', null)
        .in('status', ['approved'])

    } else if (roleName === 'Head Office Head of Department') {
      // HOD sees HO requisitions not yet HOD-approved, EXCLUDING HO Central Store Keeper submissions
      const { data: skRole } = await supabaseAdmin
        .from('user_roles')
        .select('id')
        .eq('name', 'Head Office Central Stores Keeper')
        .single()

      query = query.is('hod_id', null)
      if (skRole?.id) {
        const { data: skUsers } = await supabaseAdmin
          .from('qcc_users')
          .select('id')
          .eq('role_id', skRole.id)
        const excludeIds = (skUsers || []).map((u: any) => u.id)
        if (excludeIds.length > 0) {
          query = query.not('requested_by', 'in', `(${excludeIds.join(',')})`)
        }
      }

    } else if (roleName === 'Head Office Executive') {
      // HO Executive sees ALL requisitions where executive has not yet acted.
      // Covers: HO staff (after HOD), HO Store Keepers (bypass HOD), Greater Accra users.
      query = query.is('executive_id', null)

    } else if (roleName === 'Head Office Account Head') {
      // Account Head sees exec-approved requisitions awaiting their sign-off
      query = query.not('executive_id', 'is', null).is('account_head_id', null)

    } else if (roleName === 'Head Office Central Stores Keeper') {
      // CSK sees all account_head-approved requisitions with status 'approved' only.
      // 'issued' = voucher generated awaiting confirmation, 'inactive' = fully done — both excluded.
      query = query
        .not('account_head_id', 'is', null)
        .in('status', ['approved'])

    } else {
      // Any other role — show only their own submissions
      query = query.eq('requested_by', userId)
    }

    const { data, error } = await query
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ requisitions: data || [] })
  } catch (err: any) {
    console.error('[requisitions/fetch] Exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
