import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId')
    const locationId = searchParams.get('locationId')

    const supabase = await createClient()

    // Get current user for authorization
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Fetch user info to check location restrictions
    const { data: userData } = await supabase
      .from('auth.users')
      .select('id, location_id, region_id')
      .eq('id', authUser.id)
      .single()

    // Build query for staff allocations (from staff_issuances table)
    let query = supabase
      .from('staff_issuances')
      .select(`
        id,
        chemical_id,
        chemicals!staff_issuances_chemical_id_fkey(name, measurement_unit),
        to_location_id,
        qcc_locations!staff_issuances_to_location_id_fkey(name),
        user_id,
        auth_users!staff_issuances_user_id_fkey(full_name),
        quantity_issued,
        measurement_unit,
        created_at,
        status
      `)
      .order('created_at', { ascending: false })

    // Apply location filter if user is not HO Executive
    if (userData?.location_id && locationId !== 'all') {
      query = query.eq('to_location_id', userData.location_id)
    } else if (locationId && locationId !== 'all') {
      query = query.eq('to_location_id', locationId)
    }

    // Apply user filter if provided
    if (userId) {
      query = query.eq('user_id', userId)
    }

    const { data: allocations, error } = await query

    if (error) {
      console.error('[v0] Allocations query error:', error)
      return NextResponse.json({ error: 'Failed to fetch allocations' }, { status: 500 })
    }

    // Format response
    const formattedAllocations = (allocations || []).map((item: any) => ({
      id: item.id,
      staff_name: item.auth_users?.full_name || 'Unknown',
      chemical_name: item.chemicals?.name || 'Unknown',
      chemical: item.chemicals?.name || 'Unknown',
      quantity: item.quantity_issued,
      unit: item.chemicals?.measurement_unit || item.measurement_unit,
      location_name: item.qcc_locations?.name || 'Unknown',
      allocation_date: item.created_at,
      status: item.status === 'CONFIRMED' ? 'Active' : item.status === 'COMPLETED' ? 'Completed' : 'Pending',
    }))

    return NextResponse.json({
      allocations: formattedAllocations,
      count: formattedAllocations.length,
    })
  } catch (error) {
    console.error('[v0] Allocations list error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
