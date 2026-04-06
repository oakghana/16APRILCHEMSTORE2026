import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const userId = parseInt(searchParams.get('userId') || '0')
    const statusFilter = searchParams.get('status')

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
    }

    // Get user's role, location, and region
    const { data: user } = await supabase
      .from('qcc_users')
      .select(`
        id, 
        location_id, 
        region_id, 
        user_roles!qcc_users_role_id_fkey(name)
      `)
      .eq('id', userId)
      .single()

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const roleName = (user.user_roles as any)?.name?.toLowerCase() || ''
    const userLocation = user.location_id
    const userRegion = user.region_id

    // Determine location scope based on role
    let locationScope: number[] = []

    if (roleName.includes('head office') && (roleName.includes('executive') || roleName.includes('admin') || roleName.includes('account'))) {
      // Head Office roles can see all requisitions nationwide
      locationScope = [] // Empty = all
    } else if (roleName.includes('regional')) {
      // Regional roles: only see their region's locations
      const { data: regionLocs } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('region_id', userRegion || userLocation)

      locationScope = regionLocs?.map((l: any) => l.id) || [userLocation]
    } else if (roleName.includes('district') || roleName.includes('zonal') || roleName.includes('field')) {
      // District/Zonal: only their own location
      locationScope = [userLocation]
    } else {
      // Default: only their own location
      locationScope = [userLocation]
    }

    // Build query for requisitions
    let query = supabase
      .from('chemical_requisitions')
      .select(`
        id,
        requisition_number,
        location_id,
        location:location_id(id, name, type, region_id),
        department,
        purpose,
        status,
        created_at,
        updated_at,
        requester_id,
        requester:requester_id(id, full_name, user_roles!qcc_users_role_id_fkey(name))
      `)
      .order('created_at', { ascending: false })

    // Apply location filter if not admin
    if (locationScope.length > 0) {
      query = query.in('location_id', locationScope)
    }

    // Apply status filter if provided
    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter)
    }

    const { data: requisitions, error } = await query

    if (error) {
      console.error('[v0] Requisitions list API error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: {
        requisitions: requisitions || [],
        roleScope: {
          role: roleName,
          locationIds: locationScope,
          userLocation,
          userRegion,
        },
      },
    })
  } catch (error) {
    console.error('[v0] Requisitions list API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
