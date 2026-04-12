import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createClient()

    // Get current authenticated user
    const { data: { user: authUser } } = await supabase.auth.getUser()

    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get user's location context
    const { data: user } = await supabase
      .from('qcc_users')
      .select('id, location_id, region_id, role_id, user_roles(name)')
      .eq('id', authUser.id)
      .maybeSingle()

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const roleName = (user.user_roles as any)?.name || ''
    const isHeadOfficeUser = ['Admin', 'Head Office Central Stores Keeper'].includes(roleName)

    // Fetch locations based on user role
    let locationsQuery = supabase.from('qcc_locations').select('id, name, type').order('name')

    if (!isHeadOfficeUser) {
      // Non-HOD users see only their location and related locations
      locationsQuery = locationsQuery.eq('id', user.location_id)
    }

    const { data: locations, error } = await locationsQuery

    if (error) {
      console.error('[v0] Error fetching locations:', error)
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: locations || [],
    })
  } catch (error) {
    console.error('[v0] Locations API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
