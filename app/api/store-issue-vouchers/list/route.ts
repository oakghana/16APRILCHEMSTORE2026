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
    const days = parseInt(searchParams.get('days') || '30')

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
    }

    // Get user's role and location
    const { data: user } = await supabase
      .from('qcc_users')
      .select('id, location_id, region_id, user_roles(name)')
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

    if (roleName.includes('head office') && (roleName.includes('executive') || roleName.includes('account') || roleName.includes('admin'))) {
      // Head Office Executive/Account/Admin can see all locations
      locationScope = [] // Empty = all
    } else if (roleName.includes('regional')) {
      // Regional Staff: only see their region's locations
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

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)
    const startDateStr = startDate.toISOString().split('T')[0]

    // Build query for store issue vouchers
    let query = supabase
      .from('store_issue_vouchers_new')
      .select(`
        id,
        voucher_number,
        issued_at,
        issue_to,
        station,
        department,
        location_id,
        total_amount_ghc,
        issued_by,
        stock_deducted,
        qcc_locations!location_id(id, name),
        issuer:qcc_users!store_issue_vouchers_new_issued_by_fkey(id, full_name)
      `)
      .gte('issued_at', startDateStr)
      .order('issued_at', { ascending: false })

    // Apply location filter if not admin
    if (locationScope.length > 0) {
      query = query.in('location_id', locationScope)
    }

    const { data: vouchers, error } = await query

    if (error) {
      console.error('[v0] Store issue vouchers fetch error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: {
        vouchers: (vouchers || []).map((v: any) => ({
          id: v.id,
          voucherNumber: v.voucher_number,
          issuedAt: v.issued_at,
          issueTo: v.issue_to,
          station: v.station,
          department: v.department,
          locationId: v.location_id,
          locationName: (v.qcc_locations as any)?.name || 'Unknown',
          totalAmountGhc: v.total_amount_ghc,
          issuedBy: (v.issuer as any)?.full_name || 'Unknown',
          stockDeducted: v.stock_deducted,
        })),
        roleScope: {
          role: roleName,
          locationIds: locationScope,
          userLocation,
          userRegion,
        },
      },
    })
  } catch (error) {
    console.error('[v0] Store issue vouchers API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
