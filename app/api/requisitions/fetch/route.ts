import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * Requisitions Fetch API
 * 
 * Updated workflow per spec:
 * - District: Staff → District Officer → Zonal Officer → Regional Manager → HO Executive → HO Central SK (issues)
 * - Regional: Staff → Regional Manager → HO Executive → HO Central SK (issues)
 * - HO: Staff → HOD → HO Executive → HO Account Head → HO Central SK (issues)
 * 
 * NOTE: District Store Keeper role has been REMOVED. District Officer now handles
 * district-level approvals. HO Central SK handles ALL issuance.
 */
export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { roleName, userId, locationId, department, zoneId } = await req.json()

    if (!roleName || !userId) {
      return NextResponse.json({ error: 'Missing roleName or userId' }, { status: 400 })
    }

    let query = supabaseAdmin
      .from('chemical_requisitions')
      .select(`
        *,
        requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, department, phone, employee_id, user_roles(name)),
        location:qcc_locations!chemical_requisitions_location_id_fkey(name, type, zone_id, qcc_regions(name)),
        requisition_items(
          id, item_number, description, quantity_figures, quantity_words,
          unit_rate, amount_ghc, works_order_no, ledger_folio, stock_on_hand,
          chemical_id,
          chemical:chemicals!requisition_items_chemical_id_fkey(id, name, measurement_unit)
        )
      `)
      .order('created_at', { ascending: false })

    switch (roleName) {
      case 'District Officer':
        // District Officer sees pending requisitions at their location
        // Excludes requests they submitted themselves — a user cannot approve their own submission
        query = query
          .eq('location_id', locationId)
          .eq('status', 'pending')
          .is('district_officer_id', null)
          .neq('requested_by', userId)
        break

      case 'Zonal Officer':
        // Zonal Officer sees district_approved requisitions in their zone
        // They need to see all districts within their zone
        if (zoneId) {
          // Get all locations in this zone first
          const { data: zoneLocations } = await supabaseAdmin
            .from('qcc_locations')
            .select('id')
            .eq('zone_id', zoneId)
          
          const locationIds = (zoneLocations || []).map((l: any) => l.id)
          
          if (locationIds.length > 0) {
            query = query
              .in('location_id', locationIds)
              .eq('status', 'district_approved')
              .is('zonal_officer_id', null)
          }
        } else {
          // Fallback: show all district_approved requisitions awaiting zonal approval
          query = query
            .eq('status', 'district_approved')
            .is('zonal_officer_id', null)
        }
        break

      case 'Regional Manager': {
        // Regional Manager sees requisitions from any location in their region
        // that are awaiting RM approval (zonal_approved or district_approved).
        // Also includes 'pending' district requisitions that skipped zonal approval.
        // Filter by locations in the RM's region using their locationId (regional office).
        const { data: regionData } = await supabaseAdmin
          .from('qcc_locations')
          .select('qcc_regions!inner(id)')
          .eq('id', locationId)
          .maybeSingle()

        const regionId = (regionData?.qcc_regions as any)?.id

        let rmQuery = query
          .is('regional_manager_id', null)
          .in('status', ['zonal_approved', 'district_approved', 'pending'])
          .neq('requested_by', userId) // RM cannot approve their own submission

        if (regionId) {
          // Get all location IDs in this region
          const { data: regionLocs } = await supabaseAdmin
            .from('qcc_locations')
            .select('id')
            .eq('region_id', regionId)

          const regionLocationIds = (regionLocs || []).map((l: any) => l.id)
          if (regionLocationIds.length > 0) {
            rmQuery = rmQuery.in('location_id', regionLocationIds)
          }
        }

        query = rmQuery
        break
      }

      case 'Regional Store Keeper':
        // Regional SK now forwards to HO Executive instead of issuing
        // They see regional_approved requisitions
        query = query
          .eq('location_id', locationId)
          .not('regional_manager_id', 'is', null)
          .eq('status', 'regional_approved')
        break

      case 'Head Office Head of Department':
        // HOD sees HO requisitions not yet HOD-approved
        // EXCLUDING HO Central Store Keeper submissions (they bypass HOD)
        const { data: skRole } = await supabaseAdmin
          .from('user_roles')
          .select('id')
          .eq('name', 'Head Office Central Stores Keeper')
          .single()

        query = query
          .eq('status', 'pending')
          .is('hod_id', null)
        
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
        break

      case 'Head Office Executive':
        // HO Executive sees ALL requisitions where executive has not yet acted.
        // This includes:
        // - HO staff (after HOD): status = 'hod_approved'
        // - HO Store Keepers (bypass HOD): status = 'pending'
        // - Regional requisitions: status = 'regional_approved'
        // - District requisitions: status = 'zonal_approved' or 'regional_approved'
        query = query
          .is('executive_id', null)
          .in('status', ['hod_approved', 'regional_approved', 'zonal_approved'])
        break

      case 'Head Office Account Head':
        // Account Head sees ho_approved requisitions awaiting their sign-off
        query = query
          .not('executive_id', 'is', null)
          .eq('status', 'ho_approved')
          .is('account_head_id', null)
        break

      case 'Head Office Central Stores Keeper':
        // HO Central SK issues ALL requisitions from all locations
        // They see account_approved, ho_approved, OR 'Approved' (legacy/combined status)
        // EXCLUDING already issued requisitions
        query = query
          .in('status', ['account_approved', 'ho_approved', 'Approved', 'approved'])
          .not('status', 'in', '(issued,inactive,rejected)')
        break

      default:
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
