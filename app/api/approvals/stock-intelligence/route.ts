import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const APPROVAL_QUEUE_BY_ROLE: Record<string, string[]> = {
  'regional manager': ['pending'],
  'district officer': ['pending'],
  'zonal officer': ['pending'],
  'zonal head': ['pending'],
  'head office head of department': ['pending'],
  'head office executive': ['hod_approved'],
  'head office account head': ['ho_approved'],
}

const APPROVED_NOT_ISSUED_STATUSES = ['regional_approved', 'hod_approved', 'ho_approved', 'account_approved', 'approved']

export async function GET(req: Request) {
  const supabase = getAdmin()

  try {
    const serverClient = await createServerClient()
    const { data: authData } = await serverClient.auth.getUser()
    const url = new URL(req.url)
    const userIdParam = url.searchParams.get('userId')

    if (!authData?.user && !userIdParam) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let userData: any = null

    if (userIdParam) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, role_id, location_id, region_id, zone_id, user_roles(name)')
        .eq('id', userIdParam)
        .maybeSingle()
      userData = data
    }

    if (!userData && authData?.user?.id) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, role_id, location_id, region_id, zone_id, user_roles(name)')
        .eq('id', authData.user.id)
        .maybeSingle()
      userData = data
    }

    if (!userData && authData?.user?.email) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, role_id, location_id, region_id, zone_id, user_roles(name)')
        .eq('email', authData.user.email)
        .maybeSingle()
      userData = data
    }

    if (!userData) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    const roleName = ((userData.user_roles as any)?.name || '').toLowerCase()
    const approverRoles = new Set([
      'head office executive',
      'head office account head',
      'head office head of department',
      'regional manager',
      'district officer',
      'zonal officer',
      'zonal head',
    ])

    if (!approverRoles.has(roleName)) {
      return NextResponse.json({ error: 'This feature is available to approvers only' }, { status: 403 })
    }

    const isGlobalApprover = roleName === 'head office executive' || roleName === 'head office account head' || roleName === 'head office head of department'

    let approvalStatuses = APPROVAL_QUEUE_BY_ROLE[roleName] || []

    if (approvalStatuses.length === 0) {
      return NextResponse.json({
        rows: [],
        summary: {
          role: (userData.user_roles as any)?.name || 'Unknown',
          queueCount: 0,
          atRiskCount: 0,
        },
      })
    }

    let requisitionsQuery = supabase
      .from('chemical_requisitions')
      .select(`
        id,
        requisition_number,
        status,
        location_id,
        target_store_id,
        department,
        officer_name,
        requisition_items(
          id,
          chemical_id,
          quantity_figures,
          chemical:chemical_id(id, name, measurement_unit)
        )
      `)
      .in('status', approvalStatuses)
      .order('created_at', { ascending: false })
      .limit(200)

    if (roleName === 'regional manager' && userData.region_id) {
      const { data: regionLocations } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('region_id', userData.region_id)

      const locationIds = (regionLocations || []).map((l: any) => l.id)
      if (locationIds.length > 0) {
        requisitionsQuery = requisitionsQuery.in('location_id', locationIds)
      }
      requisitionsQuery = requisitionsQuery.is('regional_manager_id', null)
    }

    if (roleName === 'district officer' && userData.location_id) {
      requisitionsQuery = requisitionsQuery
        .eq('location_id', userData.location_id)
        .is('district_officer_id', null)
    }

    if ((roleName === 'zonal officer' || roleName === 'zonal head') && userData.zone_id) {
      const { data: zoneLocations } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('zone_id', userData.zone_id)

      const zoneLocationIds = (zoneLocations || []).map((l: any) => l.id)
      if (zoneLocationIds.length > 0) {
        requisitionsQuery = requisitionsQuery.in('location_id', zoneLocationIds)
      }
      requisitionsQuery = requisitionsQuery.is('zonal_officer_id', null)
    }

    if (roleName === 'head office head of department') {
      requisitionsQuery = requisitionsQuery.is('hod_id', null)
    }

    const { data: requisitions, error: reqErr } = await requisitionsQuery
    if (reqErr) {
      return NextResponse.json({ error: reqErr.message }, { status: 500 })
    }

    // Stock for approval decisions should come from the issuing store (Nsawam) when target_store_id is not set.
    const { data: nsawamLocation } = await supabase
      .from('qcc_locations')
      .select('id, name')
      .or('name.ilike.%nsawam%,name.ilike.%head office%nsawam%')
      .eq('active', true)
      .limit(1)
      .maybeSingle()

    const defaultStockLocationId = Number((nsawamLocation as any)?.id || 0)

    const items = (requisitions || []).flatMap((r: any) =>
      (r.requisition_items || []).map((it: any) => ({
        requisition_id: r.id,
        requisition_number: r.requisition_number,
        status: r.status,
        department: r.department,
        officer_name: r.officer_name,
        requester_location_id: Number(r.location_id || 0),
        stock_location_id: Number(r.target_store_id || defaultStockLocationId || r.location_id || 0),
        chemical_id: Number(it.chemical_id || 0),
        requested_qty: Number(it.quantity_figures || 0),
        chemical_name: it.chemical?.name || `Chemical #${it.chemical_id}`,
        unit: it.chemical?.measurement_unit || 'units',
      }))
    ).filter((x: any) => x.stock_location_id && x.chemical_id && x.requested_qty > 0)

    if (items.length === 0) {
      return NextResponse.json({
        rows: [],
        summary: {
          role: (userData.user_roles as any)?.name || 'Unknown',
          queueCount: requisitions?.length || 0,
          atRiskCount: 0,
        },
      })
    }

    const uniqueChemicalIds = Array.from(new Set(items.map((i: any) => i.chemical_id)))
    const uniqueStockLocationIds = Array.from(new Set(items.map((i: any) => i.stock_location_id)))

    const { data: stockRows, error: stockErr } = await supabase
      .from('chemical_stock')
      .select('chemical_id, location_id, current_stock, reserved_stock')
      .in('chemical_id', uniqueChemicalIds)
      .in('location_id', uniqueStockLocationIds)

    if (stockErr) {
      return NextResponse.json({ error: stockErr.message }, { status: 500 })
    }

    // Already approved but not issued quantities for same stock lines.
    let approvedBacklogQuery = supabase
      .from('chemical_requisitions')
      .select('id, status, location_id, target_store_id, requisition_items(chemical_id, quantity_figures)')
      .in('status', APPROVED_NOT_ISSUED_STATUSES)
      .limit(500)

    if (!isGlobalApprover) {
      if (roleName === 'regional manager' && userData.region_id) {
        const { data: regionLocations } = await supabase
          .from('qcc_locations')
          .select('id')
          .eq('region_id', userData.region_id)
        const locationIds = (regionLocations || []).map((l: any) => l.id)
        if (locationIds.length > 0) {
          approvedBacklogQuery = approvedBacklogQuery.in('location_id', locationIds)
        }
      }

      if (roleName === 'district officer' && userData.location_id) {
        approvedBacklogQuery = approvedBacklogQuery.eq('location_id', userData.location_id)
      }

      if ((roleName === 'zonal officer' || roleName === 'zonal head') && userData.zone_id) {
        const { data: zoneLocations } = await supabase
          .from('qcc_locations')
          .select('id')
          .eq('zone_id', userData.zone_id)
        const zoneLocationIds = (zoneLocations || []).map((l: any) => l.id)
        if (zoneLocationIds.length > 0) {
          approvedBacklogQuery = approvedBacklogQuery.in('location_id', zoneLocationIds)
        }
      }
    }

    const { data: approvedReqs } = await approvedBacklogQuery

    const approvedPendingMap: Record<string, number> = {}
    for (const req of approvedReqs || []) {
      const sourceLocationId = Number((req as any).target_store_id || defaultStockLocationId || (req as any).location_id || 0)
      for (const it of (req as any).requisition_items || []) {
        const chemicalId = Number((it as any).chemical_id || 0)
        const qty = Number((it as any).quantity_figures || 0)
        if (!sourceLocationId || !chemicalId || qty <= 0) continue
        const key = `${sourceLocationId}:${chemicalId}`
        approvedPendingMap[key] = (approvedPendingMap[key] || 0) + qty
      }
    }

    const stockMap = new Map<string, any>()
    for (const s of stockRows || []) {
      const key = `${Number((s as any).location_id)}:${Number((s as any).chemical_id)}`
      stockMap.set(key, s)
    }

    const rows = items.map((item: any) => {
      const key = `${item.stock_location_id}:${item.chemical_id}`
      const stock = stockMap.get(key)
      const currentStock = Number(stock?.current_stock || 0)
      const reservedStock = Number(stock?.reserved_stock || 0)
      const approvedNotIssued = Number(approvedPendingMap[key] || 0)
      const projectedRemaining = currentStock - approvedNotIssued - item.requested_qty
      const shortage = projectedRemaining < 0

      return {
        requisitionId: item.requisition_id,
        requisitionNumber: item.requisition_number,
        approvalStatus: item.status,
        department: item.department || '',
        requester: item.officer_name || '',
        locationId: item.stock_location_id,
        locationName: '',
        chemicalId: item.chemical_id,
        chemicalName: item.chemical_name,
        unit: item.unit,
        requestedQty: item.requested_qty,
        currentStock,
        reservedStock,
        approvedNotIssuedQty: approvedNotIssued,
        projectedRemaining,
        shortage,
      }
    })

    const locationIds = Array.from(new Set(rows.map((r: any) => r.locationId).filter(Boolean)))
    if (locationIds.length > 0) {
      const { data: locationRows } = await supabase
        .from('qcc_locations')
        .select('id, name')
        .in('id', locationIds)

      const locationMap = new Map((locationRows || []).map((loc: any) => [Number(loc.id), loc.name]))
      for (const row of rows) {
        row.locationName = locationMap.get(Number(row.locationId)) || `Location #${row.locationId}`
      }
    }

    return NextResponse.json({
      rows,
      summary: {
        role: (userData.user_roles as any)?.name || 'Unknown',
        queueCount: requisitions?.length || 0,
        atRiskCount: rows.filter((r: any) => r.shortage).length,
      },
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to load stock intelligence' }, { status: 500 })
  }
}
