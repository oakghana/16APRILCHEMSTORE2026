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
 * Correct workflow per spec:
 * 
 * 1. HEAD OFFICE WORKFLOW:
 *    Requester → HOD → HO Executive → HO Account Head → Central Store Keeper (issues)
 * 
 * 2. REGIONAL WORKFLOW:
 *    Requester → Regional Manager → Regional Store Keeper (issues)
 * 
 * 3. DISTRICT/ZONAL WORKFLOW:
 *    Requester → District Officer/Zonal Head → District Officer (issues)
 *    NOTE: No separate store keeper - District Officer handles approval AND issuance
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
        if (zoneId) {
          // Get all locations in this zone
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

      case 'Regional Manager':
        // Regional Manager sees:
        // 1. Zonal-approved requisitions from districts in their region (district workflow)
        // 2. Pending requisitions from their OWN regional office (regional workflow)
        console.log('[v0] Regional Manager fetch - looking for zonal_approved AND pending regional requisitions, locationId:', locationId)
        
        // Get the region info for this RM's location
        const { data: rmLocation } = await supabaseAdmin
          .from('qcc_locations')
          .select('id, type, region_id, qcc_regions(id, name)')
          .eq('id', locationId)
          .single()
        
        const regionId = rmLocation?.region_id || rmLocation?.qcc_regions?.id
        
        // Get all regional office locations in the same region
        const { data: regionalLocations } = await supabaseAdmin
          .from('qcc_locations')
          .select('id')
          .eq('region_id', regionId)
          .in('type', ['Regional Office', 'Region', 'regional', 'Regional'])
        
        const regionalLocationIds = (regionalLocations || []).map((l: any) => l.id)
        if (!regionalLocationIds.includes(locationId)) {
          regionalLocationIds.push(locationId)
        }
        
        // Query for both district escalations AND regional submissions
        // Must not have RM approval yet
        const { data: rmRequisitions, error: rmError } = await supabaseAdmin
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
          .is('regional_manager_id', null)
        
        if (rmError) {
          console.error('[v0] RM query error:', rmError)
        } else {
          // Filter locally for both statuses
          const rmReqs = (rmRequisitions || []).filter((r: any) => 
            (r.status === 'zonal_approved') ||
            (r.status === 'pending' && regionalLocationIds.includes(r.location_id))
          )
          console.log('[v0] RM found', rmReqs.length, 'requisitions')
          return NextResponse.json({ requisitions: rmReqs || [] })
        }
        
        // Fallback to just zonal_approved
        query = query.eq('status', 'zonal_approved')
        break

      case 'Regional Store Keeper':
        // Regional SK sees regional_approved requisitions at their location to issue
        // After RM approval, status = 'regional_approved', RSK can then issue chemicals
        console.log('[v0] Regional Store Keeper fetch - looking for regional_approved requisitions at locationId:', locationId)
        query = query
          .eq('location_id', locationId)
          .eq('status', 'regional_approved')
        break

      case 'Head Office Head of Department':
        // HOD sees HO requisitions not yet HOD-approved
        // EXCLUDING HO Central Store Keeper submissions (they bypass HOD)
        // Only shows requests from HO locations (location_id = 1 typically is Head Office)
        const { data: skRole } = await supabaseAdmin
          .from('user_roles')
          .select('id')
          .eq('name', 'Head Office Central Stores Keeper')
          .single()

        // Get HO location IDs
        const { data: hoLocations } = await supabaseAdmin
          .from('qcc_locations')
          .select('id')
          .in('type', ['Head Office', 'HO', 'head_office', 'head office'])
        
        const hoLocationIds = (hoLocations || []).map((l: any) => l.id)
        // Fallback: if no HO locations found, assume location 1 is HO
        if (hoLocationIds.length === 0) {
          hoLocationIds.push(1)
        }

        query = query
          .eq('status', 'pending')
          .is('hod_id', null)
          .in('location_id', hoLocationIds)
        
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
        // HO Executive sees ONLY HO requisitions after HOD approval
        // Per spec: Requester → HOD → HO Executive → HO Accounts Head → Central SK
        // HO Executive sees hod_approved status (awaiting their approval)
        console.log('[v0] HO Executive fetch - looking for hod_approved status')
        query = query
          .is('executive_id', null)
          .eq('status', 'hod_approved')
        break

      case 'Head Office Account Head':
        // Account Head sees ho_approved requisitions awaiting their sign-off
        // Per spec: HOD → HO Executive → HO Account Head → Central SK
        // Account Head sees ho_approved (after HO Executive approval)
        console.log('[v0] Account Head fetch - looking for ho_approved status')
        query = query
          .eq('status', 'ho_approved')
          .is('account_head_id', null)
        break

      case 'Head Office Central Stores Keeper':
        // HO Central SK issues HO requisitions after Account Head approval
        // Per spec: HOD → HO Executive → HO Account Head → Central SK (issues)
        // They see account_approved status only
        console.log('[v0] Central SK fetch - looking for account_approved status')
        query = query
          .eq('status', 'account_approved')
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
