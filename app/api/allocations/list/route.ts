import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminRole, isCentralKeeperRole, isHeadOfficeAccountHeadRole, isHeadOfficeExecutiveRole } from '@/lib/role-utils'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId')
    const locationId = searchParams.get('locationId')

    const supabase = await createClient()

    // Get current user for authorization
    const { data: { user: authUser } } = await supabase.auth.getUser()

    let userData: any = null

    if (authUser) {
      const { data: byId } = await supabase
        .from('qcc_users')
        .select('id, email, location_id, region_id, status, is_deactivated, user_roles(name)')
        .eq('id', authUser.id)
        .maybeSingle()

      if (byId) {
        userData = byId
      } else if (authUser.email) {
        const { data: byEmail } = await supabase
          .from('qcc_users')
          .select('id, email, location_id, region_id, status, is_deactivated, user_roles(name)')
          .eq('email', authUser.email.toLowerCase())
          .maybeSingle()
        userData = byEmail || null
      }
    }

    if (!userData && userId) {
      const parsedId = Number(userId)
      if (!Number.isNaN(parsedId)) {
        const { data: byParam } = await supabase
          .from('qcc_users')
          .select('id, email, location_id, region_id, status, is_deactivated, user_roles(name)')
          .eq('id', parsedId)
          .maybeSingle()
        userData = byParam || null
      }
    }

    if (!userData) {
      return NextResponse.json({ error: 'User profile not found for allocations' }, { status: 404 })
    }

    const userInactive = userData.is_deactivated === true || userData.status === 'inactive' || userData.status === 'deactivated'
    if (userInactive) {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const roleName = (userData.user_roles as any)?.name || ''
    const isHeadOfficeUser =
      isAdminRole(roleName) ||
      isCentralKeeperRole(roleName) ||
      isHeadOfficeExecutiveRole(roleName) ||
      isHeadOfficeAccountHeadRole(roleName)

    // Build query for staff allocations (aligned to staff_issuances schema)
    let query = supabase
      .from('staff_issuances')
      .select('id, chemical_id, from_location_id, issued_to_staff_id, issued_by_user_id, quantity_issued, measurement_unit, issue_date, created_at, status')
      .order('created_at', { ascending: false })

    // Apply user/location scope
    if (!isHeadOfficeUser) {
      query = query.eq('issued_to_staff_id', userData.id)
    }

    // Apply user filter if provided
    if (userId) {
      query = query.eq('issued_to_staff_id', Number(userId))
    }

    const { data: allocations, error } = await query

    if (error) {
      console.error('[v0] Allocations query error:', error)
      return NextResponse.json({ error: error.message || 'Failed to fetch allocations' }, { status: 500 })
    }

    const rows = allocations || []

    const chemicalIds = Array.from(new Set(rows.map((r: any) => r.chemical_id).filter(Boolean)))
    const recipientIds = Array.from(new Set(rows.map((r: any) => r.issued_to_staff_id).filter(Boolean)))
    const issuerIds = Array.from(new Set(rows.map((r: any) => r.issued_by_user_id).filter(Boolean)))
    const staffIds = Array.from(new Set([...recipientIds, ...issuerIds]))

    const [chemicalsRes, usersRes] = await Promise.all([
      chemicalIds.length
        ? supabase.from('chemicals').select('id, name, measurement_unit').in('id', chemicalIds)
        : Promise.resolve({ data: [], error: null } as any),
      staffIds.length
        ? supabase.from('qcc_users').select('id, full_name, location_id').in('id', staffIds)
        : Promise.resolve({ data: [], error: null } as any),
    ])

    const chemMap = new Map((chemicalsRes.data || []).map((c: any) => [c.id, c]))
    const recipients = (usersRes.data || []).filter((u: any) => recipientIds.includes(u.id))
    const recipientLocationIds = Array.from(new Set(recipients.map((u: any) => u.location_id).filter(Boolean)))

    const { data: recipientLocations } = recipientLocationIds.length
      ? await supabase.from('qcc_locations').select('id, name').in('id', recipientLocationIds)
      : { data: [] as any[] }

    const locMap = new Map((recipientLocations || []).map((l: any) => [l.id, l]))
    const userMap = new Map((usersRes.data || []).map((u: any) => [u.id, u]))

    // Format response
    const formattedAllocations = rows.map((item: any) => {
      const chem = chemMap.get(item.chemical_id)
      const staff = userMap.get(item.issued_to_staff_id)
      const loc = locMap.get(staff?.location_id)

      return {
        id: item.id,
        staff_name: staff?.full_name || 'Unknown',
        chemical_name: chem?.name || 'Unknown',
        chemical: chem?.name || 'Unknown',
        quantity: item.quantity_issued,
        unit: chem?.measurement_unit || item.measurement_unit,
        location_id: staff?.location_id || null,
        location_name: loc?.name || 'Unknown',
        allocation_date: item.issue_date || item.created_at,
        status: item.status === 'CONFIRMED' ? 'Active' : item.status === 'COMPLETED' ? 'Completed' : 'Pending',
      }
    })

    const filteredAllocations =
      isHeadOfficeUser && locationId && locationId !== 'all'
        ? formattedAllocations.filter((a: any) => String(a.location_id || '') === String(locationId))
        : formattedAllocations

    return NextResponse.json({
      allocations: filteredAllocations,
      count: filteredAllocations.length,
    })
  } catch (error) {
    console.error('[v0] Allocations list error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
