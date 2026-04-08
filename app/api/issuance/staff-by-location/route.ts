import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isCentralKeeperRole, isHeadOfficeScopeRole } from '@/lib/role-utils'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * POST /api/issuance/staff-by-location
 * Returns staff list appropriate for issuance "Issue To" dropdown.
 * Logic:
 *  - HO Central SK  → all staff at HO + all regional locations
 *  - Regional SK/RM → all staff in their region (all locations with same region_id)
 *  - Zonal user     → all staff in same zone (zone_id match)
 *  - District user  → staff at the same location + parent location
 */
export async function POST(req: Request) {
  const supabase = getAdmin()
  try {
    const { userId, locationId, regionId, zoneId, roleName } = await req.json()

    if (!userId) return NextResponse.json({ error: 'userId required' }, { status: 400 })

    const isHO = isHeadOfficeScopeRole(roleName) || isCentralKeeperRole(roleName)
    const isRegional = roleName?.toLowerCase().includes('regional')
    const isZonal = roleName?.toLowerCase().includes('zonal')

    let staffQuery = supabase
      .from('qcc_users')
      .select(`
        id,
        full_name,
        department,
        employee_id,
        location_id,
        region_id,
        zone_id,
        role_id,
        user_roles!inner(name),
        qcc_locations(id, name, type, region_id, zone_id)
      `)
      .eq('is_deactivated', false)
      .order('full_name')

    if (isHO) {
      // HO sees everyone
    } else if (isRegional && regionId) {
      // Regional SK/RM: all users in same region via qcc_locations.region_id
      const { data: regionLocs } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('region_id', regionId)

      const locIds = (regionLocs || []).map((l: any) => l.id)
      if (locIds.length > 0) {
        staffQuery = staffQuery.in('location_id', locIds)
      } else {
        staffQuery = staffQuery.eq('region_id', regionId)
      }
    } else if (isZonal && zoneId) {
      // Zonal: all users in same zone
      const { data: zoneLocs } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('zone_id', zoneId)

      const locIds = (zoneLocs || []).map((l: any) => l.id)
      if (locIds.length > 0) {
        staffQuery = staffQuery.in('location_id', locIds)
      } else {
        staffQuery = staffQuery.eq('zone_id', zoneId)
      }
    } else if (locationId) {
      // District / default: same location + parent location
      const { data: thisLoc } = await supabase
        .from('qcc_locations')
        .select('id, parent_location_id')
        .eq('id', locationId)
        .single()

      const locIds = [locationId]
      if (thisLoc?.parent_location_id) locIds.push(thisLoc.parent_location_id)
      staffQuery = staffQuery.in('location_id', locIds)
    }

    const { data: staff, error } = await staffQuery

    if (error) {
      console.error('[v0] staff-by-location error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const mapped = (staff || []).map((u: any) => ({
      id: u.id,
      full_name: u.full_name,
      department: u.department || '',
      employee_id: u.employee_id || '',
      role_name: u.user_roles?.name || '',
      location_id: u.location_id,
      location_name: u.qcc_locations?.name || '',
      location_type: u.qcc_locations?.type || '',
    }))

    return NextResponse.json({ staff: mapped })
  } catch (err: any) {
    console.error('[v0] staff-by-location exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
