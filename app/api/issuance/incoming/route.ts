import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * GET /api/issuance/incoming
 * Fetch all incoming issuances for a staff member to confirm
 * Staff see issuances sent TO their location/station for confirmation
 */
export async function GET(req: Request) {
  const supabase = getAdmin()
  try {
    const url = new URL(req.url)
    const userId = url.searchParams.get('userId')
    const locationId = url.searchParams.get('locationId')
    const status = url.searchParams.get('status') || 'pending'

    if (!userId) {
      return NextResponse.json({ error: 'userId required' }, { status: 400 })
    }

    // Get user info to determine their location and role
    const { data: userInfo, error: userError } = await supabase
      .from('qcc_users')
      .select('location_id, full_name, role_id')
      .eq('id', userId)
      .single()

    if (userError || !userInfo) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const userLocationId = locationId || userInfo.location_id

    // Get user's role to determine access
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('name')
      .eq('id', userInfo.role_id)
      .single()

    // ===== FETCH INCOMING STAFF ISSUANCES =====
    // These are issuances where issued_to_staff_id = current user
    let incomingIssuancesQuery = supabase
      .from('staff_issuances')
      .select(`
        id, siv_number, issue_date, quantity_issued, quantity_remaining,
        measurement_unit, rate, amount_ghs, status, issue_to_station,
        chemical_id, from_location_id, issued_to_staff_id,
        chemicals(id, name, measurement_unit),
        from_location:from_location_id(id, name, type)
      `)
      .eq('issued_to_staff_id', userId)
      .eq('is_deactivated', false)
      .order('issue_date', { ascending: false })

    // Filter by status if provided
    if (status && status !== 'all') {
      incomingIssuancesQuery = incomingIssuancesQuery.eq('status', status)
    }

    const { data: incomingIssuances, error: issuanceError } = await incomingIssuancesQuery

    if (issuanceError) throw issuanceError

    // ===== FETCH INCOMING LOCATION ISSUANCES =====
    // These are store issue vouchers sent TO user's location
    let incomingVouchersQuery = supabase
      .from('store_issue_vouchers_new')
      .select(`
        id, voucher_number, issued_at, issue_to, station,
        total_amount_ghc, stock_deducted, location_id,
        issued_by, confirmation_status,
        issuer:issued_by(id, full_name)
      `)
      .eq('location_id', userLocationId)
      .eq('is_deactivated', false)
      .order('issued_at', { ascending: false })

    // Filter by confirmation status
    if (status !== 'all') {
      const confirmStatus = status === 'pending' ? 'pending' : 'confirmed'
      incomingVouchersQuery = incomingVouchersQuery.eq('confirmation_status', confirmStatus)
    }

    const { data: incomingVouchers, error: vouchersError } = await incomingVouchersQuery

    if (vouchersError) throw vouchersError

    // Combine and format results
    const result = {
      staff_issuances: (incomingIssuances || []).map(si => ({
        id: si.id,
        type: 'staff_issuance',
        siv_number: si.siv_number,
        issued_date: si.issue_date,
        quantity: si.quantity_issued,
        remaining: si.quantity_remaining,
        unit: si.measurement_unit,
        chemical: (si.chemicals as any)?.name,
        from_location: (si.from_location as any)?.name,
        destination: si.issue_to_station,
        status: si.status,
        issued_by: userInfo.full_name,
      })),
      location_vouchers: (incomingVouchers || []).map(v => ({
        id: v.id,
        type: 'location_voucher',
        voucher_number: v.voucher_number,
        issued_date: v.issued_at,
        total_amount: v.total_amount_ghc,
        destination: v.issue_to || v.station,
        issued_by: (v.issuer as any)?.full_name,
        status: v.confirmation_status || 'pending',
      })),
      count: {
        staff_issuances: incomingIssuances?.length || 0,
        location_vouchers: incomingVouchers?.length || 0,
        total: (incomingIssuances?.length || 0) + (incomingVouchers?.length || 0),
      }
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('[v0] Incoming issuance error:', error)
    return NextResponse.json({ error: 'Failed to fetch incoming issuances' }, { status: 500 })
  }
}
