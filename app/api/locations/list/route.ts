import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userIdParam = searchParams.get('userId')
    const userRoleParam = searchParams.get('userRole') || ''
    const locationIdParam = searchParams.get('locationId')

    const supabase = await createClient()

    // Get current user for authorization
    const { data: { user: authUser } } = await supabase.auth.getUser()

    let resolvedUser: any = null

    if (authUser) {
      const { data: userById } = await supabase
        .from('qcc_users')
        .select('id, email, location_id, region_id, user_roles(name)')
        .eq('id', authUser.id)
        .maybeSingle()

      if (userById) {
        resolvedUser = userById
      } else if (authUser.email) {
        const { data: userByEmail } = await supabase
          .from('qcc_users')
          .select('id, email, location_id, region_id, user_roles(name)')
          .eq('email', authUser.email.toLowerCase())
          .maybeSingle()
        resolvedUser = userByEmail || null
      }
    }

    if (!resolvedUser && userIdParam) {
      const parsedId = Number(userIdParam)
      if (!Number.isNaN(parsedId)) {
        const { data: userByParam } = await supabase
          .from('qcc_users')
          .select('id, email, location_id, region_id, user_roles(name)')
          .eq('id', parsedId)
          .maybeSingle()
        resolvedUser = userByParam || null
      }
    }

    if (!resolvedUser && !userRoleParam) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Fetch user role to check if they're a head office user
    const roleName = (resolvedUser?.user_roles as any)?.name || userRoleParam
    const isHeadOfficeUser = ['Admin', 'Head Office Central Stores Keeper', 'Head Office Executive'].includes(roleName)

    let query = supabase
      .from('qcc_locations')
      .select('id, name, type, region_id')
      .eq('active', true)
      .order('name', { ascending: true })

    // If not head office user, filter by their location
    if (!isHeadOfficeUser) {
      const regionId = resolvedUser?.region_id
      const fallbackLocationId = locationIdParam ? Number(locationIdParam) : null

      if (regionId) {
        query = query.eq('region_id', regionId)
      } else if (fallbackLocationId && !Number.isNaN(fallbackLocationId)) {
        query = query.eq('id', fallbackLocationId)
      }
    }

    const { data: locations, error } = await query

    if (error) {
      console.error('[v0] Locations query error:', error)
      return NextResponse.json({ error: 'Failed to fetch locations', details: error.message }, { status: 500 })
    }

    return NextResponse.json({
      locations: locations || [],
      count: (locations || []).length,
    })
  } catch (error) {
    console.error('[v0] Locations fetch error:', error)
    return NextResponse.json({ error: 'Internal server error', details: (error as any).message }, { status: 500 })
  }
}
