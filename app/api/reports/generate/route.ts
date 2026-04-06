import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const reportType = searchParams.get('reportType') || 'stock-levels'
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const chemical = searchParams.get('chemical')
    const location = searchParams.get('location')
    const userId = searchParams.get('userId')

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

    let records: any[] = []

    if (reportType === 'stock-levels') {
      // Build stock levels query
      let query = supabase
        .from('chemical_stock')
        .select(`
          id,
          current_stock,
          minimum_stock,
          maximum_stock,
          reserved_stock,
          location_id,
          chemical_id,
          chemicals!chemical_stock_chemical_id_fkey(name, measurement_unit),
          qcc_locations!chemical_stock_location_id_fkey(name)
        `)

      // Apply location filter if user is not HO Executive
      if (userData?.location_id && location !== 'all') {
        query = query.eq('location_id', userData.location_id)
      } else if (location && location !== 'all') {
        query = query.eq('location_id', location)
      }

      if (chemical && chemical !== 'all') {
        // Filter by chemical name - need to match chemical_id first
        const { data: chemData } = await supabase
          .from('chemicals')
          .select('id')
          .ilike('name', `%${chemical}%`)
          .limit(1)

        if (chemData && chemData.length > 0) {
          query = query.eq('chemical_id', chemData[0].id)
        }
      }

      const { data: stockData, error } = await query

      if (error) {
        console.error('[v0] Stock levels query error:', error)
        return NextResponse.json({ error: 'Failed to fetch stock levels' }, { status: 500 })
      }

      records = (stockData || []).map((item: any) => {
        const status =
          item.current_stock < item.minimum_stock
            ? 'Low'
            : item.current_stock > item.maximum_stock
              ? 'Overstocked'
              : 'Normal'

        return {
          id: item.id,
          chemical: item.chemicals?.name || 'Unknown',
          chemical_name: item.chemicals?.name || 'Unknown',
          location: item.qcc_locations?.name || 'Unknown',
          location_name: item.qcc_locations?.name || 'Unknown',
          currentStock: item.current_stock,
          current_stock: item.current_stock,
          minimumStock: item.minimum_stock,
          minimum_stock: item.minimum_stock,
          maximumStock: item.maximum_stock,
          maximum_stock: item.maximum_stock,
          unit: item.chemicals?.measurement_unit || 'units',
          unitPrice: '-',
          status: status,
        }
      })
    } else if (reportType === 'issuance') {
      // Build issuance query
      let query = supabase
        .from('staff_issuances')
        .select(`
          id,
          chemical_id,
          chemicals!staff_issuances_chemical_id_fkey(name, measurement_unit),
          from_location_id,
          to_location_id,
          qcc_locations_from:qcc_locations!staff_issuances_from_location_id_fkey(name),
          qcc_locations_to:qcc_locations!staff_issuances_to_location_id_fkey(name),
          quantity_issued,
          created_at
        `)
        .order('created_at', { ascending: false })

      // Apply date filters
      if (dateFrom) {
        query = query.gte('created_at', `${dateFrom}T00:00:00`)
      }
      if (dateTo) {
        query = query.lte('created_at', `${dateTo}T23:59:59`)
      }

      // Apply location filter
      if (userData?.location_id && location !== 'all') {
        query = query.or(`from_location_id.eq.${userData.location_id},to_location_id.eq.${userData.location_id}`)
      } else if (location && location !== 'all') {
        query = query.or(`from_location_id.eq.${location},to_location_id.eq.${location}`)
      }

      const { data: issuanceData, error } = await query

      if (error) {
        console.error('[v0] Issuance query error:', error)
        return NextResponse.json({ error: 'Failed to fetch issuances' }, { status: 500 })
      }

      records = (issuanceData || []).map((item: any) => ({
        id: item.id,
        chemical: item.chemicals?.name || 'Unknown',
        chemical_name: item.chemicals?.name || 'Unknown',
        fromLocation: item.qcc_locations_from?.name || 'Unknown',
        toLocation: item.qcc_locations_to?.name || 'Unknown',
        quantity: item.quantity_issued,
        unit: item.chemicals?.measurement_unit || 'units',
        date: new Date(item.created_at).toLocaleDateString('en-GB'),
      }))
    }

    return NextResponse.json({
      records,
      count: records.length,
      reportType,
    })
  } catch (error) {
    console.error('[v0] Reports generation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
