import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function GET(req: Request) {
  const supabase = getAdmin()
  try {
    const { searchParams } = new URL(req.url)
    const locationId = searchParams.get('location_id')
    const userId = searchParams.get('user_id')

    if (!userId) {
      return NextResponse.json({ error: 'user_id required' }, { status: 400 })
    }

    console.log('[v0] Fetching stock analytics for user:', userId, 'location:', locationId)

    // Get user's role and location restrictions
    const { data: user } = await supabase
      .from('qcc_users')
      .select('id, role_id, location_id, user_roles(name, permissions)')
      .eq('id', userId)
      .single()

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const userRole = user.user_roles?.name || ''
    const userLocationId = user.location_id
    const allPermissions = JSON.parse(user.user_roles?.permissions || '[]')

    // Determine which locations user can see
    let locationFilter = []
    if (userRole?.toLowerCase().includes('head office')) {
      if (locationId) {
        locationFilter = [Number(locationId)]
      } else {
        // Head office can see all HO locations
        const { data: hoLocations } = await supabase
          .from('qcc_locations')
          .select('id')
          .ilike('type', '%Head Office%')
        locationFilter = hoLocations?.map(l => l.id) || [userLocationId]
      }
    } else if (userRole?.toLowerCase().includes('regional')) {
      // Regional can see only their region
      const { data: regionLocations } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('region_id', user.location_id)
      locationFilter = regionLocations?.map(l => l.id) || [userLocationId]
    } else {
      // Others see only their location
      locationFilter = [userLocationId]
    }

    // Fetch stock data
    const { data: stocks } = await supabase
      .from('chemical_stock')
      .select(`
        id,
        chemical_id,
        location_id,
        current_stock,
        minimum_level,
        maximum_level,
        reserved_stock,
        last_updated,
        chemicals(id, name, measurement_unit, preparation_rate),
        qcc_locations(id, name, type)
      `)
      .in('location_id', locationFilter)
      .order('current_stock', { ascending: true })

    // Fetch recent transactions for movement trends
    const { data: logs } = await supabase
      .from('location_stock_logs')
      .select(`
        id,
        chemical_id,
        location_id,
        transaction_type,
        quantity_change,
        created_at,
        chemicals(name)
      `)
      .in('location_id', locationFilter)
      .order('created_at', { ascending: false })
      .limit(100)

    // Process data
    const stockOverview = stocks?.map(s => ({
      chemical_id: s.chemical_id,
      chemical_name: (s.chemicals as any)?.name || 'Unknown',
      unit: (s.chemicals as any)?.measurement_unit || '',
      location: (s.qcc_locations as any)?.name || '',
      current: s.current_stock || 0,
      minimum: s.minimum_level || 0,
      maximum: s.maximum_level || 0,
      reserved: s.reserved_stock || 0,
      available: Math.max(0, (s.current_stock || 0) - (s.reserved_stock || 0)),
      status: (s.current_stock || 0) < (s.minimum_level || 0) ? 'low' : 
              (s.current_stock || 0) > (s.maximum_level || 0) ? 'excess' : 'optimal',
      lastUpdated: s.last_updated,
    })) || []

    // Group transactions by chemical for movement trends
    const movements = new Map<number, any>()
    logs?.forEach(log => {
      if (!movements.has(log.chemical_id)) {
        movements.set(log.chemical_id, {
          chemical_id: log.chemical_id,
          chemical_name: (log.chemicals as any)?.name || '',
          transactions: [],
          netChange: 0,
        })
      }
      const entry = movements.get(log.chemical_id)
      entry.transactions.push({
        type: log.transaction_type,
        quantity: log.quantity_change,
        date: log.created_at,
      })
      entry.netChange += log.quantity_change || 0
    })

    return NextResponse.json({
      success: true,
      user_role: userRole,
      stock_overview: stockOverview,
      movement_trends: Array.from(movements.values()),
      summary: {
        total_chemicals: stockOverview.length,
        low_stock_count: stockOverview.filter(s => s.status === 'low').length,
        excess_stock_count: stockOverview.filter(s => s.status === 'excess').length,
      },
    })
  } catch (error: any) {
    console.error('[v0] Stock analytics error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
