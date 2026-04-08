import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()

    // Get current user for authorization
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Fetch user role to check if they're a head office user
    const { data: userData } = await supabase
      .from('qcc_users')
      .select('id, user_roles(name)')
      .eq('id', authUser.id)
      .single()

    if (!userData) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const roleName = (userData.user_roles as any)?.name || ''
    const isHeadOfficeUser = ['Admin', 'Head Office Central Stores Keeper'].includes(roleName)

    let query = supabase
      .from('qcc_locations')
      .select('id, name, type, region_id')
      .eq('active', true)
      .order('name', { ascending: true })

    // If not head office user, filter by their location
    if (!isHeadOfficeUser) {
      const { data: userLocationData } = await supabase
        .from('qcc_users')
        .select('location_id, region_id')
        .eq('id', authUser.id)
        .single()

      if (userLocationData) {
        // For regional users, show locations in their region
        query = query.eq('region_id', userLocationData.region_id)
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
