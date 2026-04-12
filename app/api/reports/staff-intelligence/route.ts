import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  isAdminRole,
  isCentralKeeperRole,
  isHeadOfficeExecutiveRole,
  isHeadOfficeHodRole,
  isRegionalManagerRole,
} from '@/lib/role-utils'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

type RoleScope = 'regional' | 'location' | 'head-office'

type StaffMetric = {
  userId: number
  name: string
  department: string
  locationName: string
  issuedActions: number
  receivedActions: number
  chemicalsHandled: number
  quantityUsed: number
  quantityIssued: number
  valueUsed: number
  performanceScore: number
  lastActivity: string | null
}

type ChemicalMetric = {
  chemicalId: number
  chemicalName: string
  unit: string
  quantityUsed: number
  usageEvents: number
  activeStaff: number
  avgWeeklyUsage: number
  previousPeriodUsage: number
  trendPercent: number
}

type SnapshotRow = {
  id?: number
  scope_user_id: number
  role_scope: string
  period: string
  week_start_date: string
  week_end_date: string
  payload: any
  created_at?: string
}

function parsePeriod(period?: string): number {
  if (period === 'monthly') return 30
  if (period === 'daily') return 7
  return 7
}

function toDateString(date: Date): string {
  return date.toISOString().split('T')[0]
}

function startOfWeek(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

function endOfWeek(date: Date): Date {
  const d = startOfWeek(date)
  d.setDate(d.getDate() + 6)
  return d
}

async function persistWeeklySnapshot(snapshot: SnapshotRow) {
  try {
    const { data: existing } = await supabase
      .from('staff_intelligence_weekly_snapshots')
      .select('id')
      .eq('scope_user_id', snapshot.scope_user_id)
      .eq('role_scope', snapshot.role_scope)
      .eq('period', snapshot.period)
      .eq('week_start_date', snapshot.week_start_date)
      .maybeSingle()

    if (existing?.id) {
      await supabase
        .from('staff_intelligence_weekly_snapshots')
        .update({ payload: snapshot.payload, week_end_date: snapshot.week_end_date, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
      return
    }

    await supabase
      .from('staff_intelligence_weekly_snapshots')
      .insert(snapshot)
  } catch (error) {
    // Best-effort persistence. If table isn't provisioned yet, reporting still works.
    console.warn('[reports/staff-intelligence] Snapshot persistence skipped:', (error as any)?.message || error)
  }
}

async function getSnapshotHistory(scopeUserId: number, roleScope: string, period: string) {
  try {
    const { data } = await supabase
      .from('staff_intelligence_weekly_snapshots')
      .select('id, scope_user_id, role_scope, period, week_start_date, week_end_date, payload, created_at')
      .eq('scope_user_id', scopeUserId)
      .eq('role_scope', roleScope)
      .eq('period', period)
      .order('week_start_date', { ascending: false })
      .limit(8)

    return (data || []) as SnapshotRow[]
  } catch (error) {
    console.warn('[reports/staff-intelligence] Snapshot history unavailable:', (error as any)?.message || error)
    return [] as SnapshotRow[]
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const userId = Number(searchParams.get('userId') || 0)
    const period = (searchParams.get('period') || 'weekly').toLowerCase()
    const days = parsePeriod(period)

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    const today = new Date()
    const currentStart = new Date(today)
    currentStart.setDate(currentStart.getDate() - days)

    const previousStart = new Date(currentStart)
    previousStart.setDate(previousStart.getDate() - days)

    const currentStartStr = toDateString(currentStart)
    const previousStartStr = toDateString(previousStart)
    const todayStr = toDateString(today)

    const { data: user, error: userError } = await supabase
      .from('qcc_users')
      .select('id, full_name, department, location_id, region_id, status, is_deactivated, user_roles(name)')
      .eq('id', userId)
      .maybeSingle()

    if (userError || !user) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    if (user.is_deactivated === true || user.status === 'inactive' || user.status === 'deactivated') {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const roleName = String((user.user_roles as any)?.name || '')
    const isRm = isRegionalManagerRole(roleName)
    const isHod = isHeadOfficeHodRole(roleName)
    const isHoAdmin = isAdminRole(roleName) || isHeadOfficeExecutiveRole(roleName) || isCentralKeeperRole(roleName)

    if (!isRm && !isHod && !isHoAdmin) {
      return NextResponse.json({ error: 'Only RM/HOD/HO users can access this report' }, { status: 403 })
    }

    let roleScope: RoleScope = 'location'
    let allowedLocationIds: number[] = []

    if (isHoAdmin) {
      roleScope = 'head-office'
      const { data: locations } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('active', true)
      allowedLocationIds = (locations || []).map((row: any) => Number(row.id)).filter(Boolean)
    } else if (isRm) {
      roleScope = 'regional'
      const regionId = Number(user.region_id || 0)
      if (!regionId) {
        return NextResponse.json({ error: 'Regional Manager has no assigned region' }, { status: 400 })
      }
      const { data: regionLocations } = await supabase
        .from('qcc_locations')
        .select('id')
        .eq('region_id', regionId)
        .eq('active', true)
      allowedLocationIds = (regionLocations || []).map((row: any) => Number(row.id)).filter(Boolean)
    } else {
      roleScope = 'location'
      allowedLocationIds = [Number(user.location_id || 0)].filter(Boolean)
    }

    if (allowedLocationIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          meta: {
            scope: roleScope,
            period,
            from: currentStartStr,
            to: todayStr,
            generatedAt: new Date().toISOString(),
            locationCount: 0,
            staffCount: 0,
          },
          kpis: {
            totalUsageQty: 0,
            totalUsageValue: 0,
            activeStaff: 0,
            totalChemicals: 0,
            lowStockCount: 0,
            reorderDueCount: 0,
          },
          staffPerformance: [],
          chemicalUsage: [],
          stockSignals: [],
          recommendations: [],
        },
      })
    }

    const issuanceSelect = `
      id,
      issue_date,
      chemical_id,
      quantity_issued,
      amount_ghs,
      from_location_id,
      issued_by_user_id,
      issued_to_staff_id,
      chemicals(id, name, measurement_unit)
    `

    const [
      { data: currentIssuances, error: currentIssuancesError },
      { data: previousIssuances, error: previousIssuancesError },
      { data: locationRows },
      { data: stockRows, error: stockError },
      { data: scopedStaffRows },
    ] = await Promise.all([
      supabase
        .from('staff_issuances')
        .select(issuanceSelect)
        .in('from_location_id', allowedLocationIds)
        .gte('issue_date', currentStartStr)
        .lte('issue_date', todayStr)
        .eq('is_deactivated', false),
      supabase
        .from('staff_issuances')
        .select(issuanceSelect)
        .in('from_location_id', allowedLocationIds)
        .gte('issue_date', previousStartStr)
        .lt('issue_date', currentStartStr)
        .eq('is_deactivated', false),
      supabase
        .from('qcc_locations')
        .select('id, name')
        .in('id', allowedLocationIds),
      supabase
        .from('chemical_stock')
        .select('chemical_id, location_id, current_stock, reserved_stock, minimum_stock, maximum_stock, chemicals(id, name, measurement_unit)')
        .in('location_id', allowedLocationIds),
      supabase
        .from('qcc_users')
        .select('id, full_name, department, location_id, status, is_deactivated')
        .in('location_id', allowedLocationIds)
        .eq('is_deactivated', false),
    ])

    if (currentIssuancesError || previousIssuancesError || stockError) {
      return NextResponse.json({
        error: currentIssuancesError?.message || previousIssuancesError?.message || stockError?.message || 'Failed to load report data',
      }, { status: 500 })
    }

    const locationNameById = new Map<number, string>()
    for (const row of locationRows || []) {
      locationNameById.set(Number((row as any).id || 0), String((row as any).name || 'Unknown Location'))
    }

    const scopedStaff = (scopedStaffRows || []).filter((row: any) => {
      if (isHod) {
        const hodDepartment = String(user.department || '').trim().toLowerCase()
        const candidateDepartment = String(row.department || '').trim().toLowerCase()
        return hodDepartment ? hodDepartment === candidateDepartment : Number(row.location_id || 0) === Number(user.location_id || 0)
      }
      return true
    })

    const involvedUserIds = Array.from(new Set([
      ...(currentIssuances || []).flatMap((row: any) => [Number(row.issued_by_user_id || 0), Number(row.issued_to_staff_id || 0)]),
      ...scopedStaff.map((row: any) => Number(row.id || 0)),
    ].filter(Boolean)))

    const { data: involvedUsers } = involvedUserIds.length > 0
      ? await supabase
          .from('qcc_users')
          .select('id, full_name, department, location_id, is_deactivated')
          .in('id', involvedUserIds)
      : ({ data: [] } as any)

    const userById = new Map<number, any>()
    for (const u of involvedUsers || []) {
      userById.set(Number((u as any).id || 0), u)
    }

    const scopedStaffIdSet = new Set(scopedStaff.map((u: any) => Number(u.id || 0)).filter(Boolean))

    const staffMetrics = new Map<number, StaffMetric>()
    const chemistryByStaff = new Map<number, Set<number>>()

    const ensureStaffMetric = (uid: number): StaffMetric | null => {
      if (!uid || !scopedStaffIdSet.has(uid)) return null
      if (!staffMetrics.has(uid)) {
        const userRow = userById.get(uid)
        staffMetrics.set(uid, {
          userId: uid,
          name: String(userRow?.full_name || `User #${uid}`),
          department: String(userRow?.department || '-'),
          locationName: locationNameById.get(Number(userRow?.location_id || 0)) || '-',
          issuedActions: 0,
          receivedActions: 0,
          chemicalsHandled: 0,
          quantityUsed: 0,
          quantityIssued: 0,
          valueUsed: 0,
          performanceScore: 0,
          lastActivity: null,
        })
        chemistryByStaff.set(uid, new Set<number>())
      }
      return staffMetrics.get(uid) || null
    }

    const chemicalMap = new Map<number, ChemicalMetric>()

    for (const row of currentIssuances || []) {
      const issuedBy = Number((row as any).issued_by_user_id || 0)
      const issuedTo = Number((row as any).issued_to_staff_id || 0)
      const chemicalId = Number((row as any).chemical_id || 0)
      const qty = Number((row as any).quantity_issued || 0)
      const amount = Number((row as any).amount_ghs || 0)
      const issueDate = String((row as any).issue_date || '')

      const issuerMetric = ensureStaffMetric(issuedBy)
      if (issuerMetric) {
        issuerMetric.issuedActions += 1
        issuerMetric.quantityIssued += qty
        issuerMetric.lastActivity = issuerMetric.lastActivity && issuerMetric.lastActivity > issueDate
          ? issuerMetric.lastActivity
          : issueDate
        chemistryByStaff.get(issuedBy)?.add(chemicalId)
      }

      const receiverMetric = ensureStaffMetric(issuedTo)
      if (receiverMetric) {
        receiverMetric.receivedActions += 1
        receiverMetric.quantityUsed += qty
        receiverMetric.valueUsed += amount
        receiverMetric.lastActivity = receiverMetric.lastActivity && receiverMetric.lastActivity > issueDate
          ? receiverMetric.lastActivity
          : issueDate
        chemistryByStaff.get(issuedTo)?.add(chemicalId)
      }

      if (!chemicalMap.has(chemicalId) && chemicalId) {
        chemicalMap.set(chemicalId, {
          chemicalId,
          chemicalName: String((row as any).chemicals?.name || 'Unknown Chemical'),
          unit: String((row as any).chemicals?.measurement_unit || 'units'),
          quantityUsed: 0,
          usageEvents: 0,
          activeStaff: 0,
          avgWeeklyUsage: 0,
          previousPeriodUsage: 0,
          trendPercent: 0,
        })
      }

      const chemicalMetric = chemicalMap.get(chemicalId)
      if (chemicalMetric) {
        chemicalMetric.quantityUsed += qty
        chemicalMetric.usageEvents += 1
      }
    }

    const activeStaffByChemical = new Map<number, Set<number>>()
    for (const row of currentIssuances || []) {
      const chemId = Number((row as any).chemical_id || 0)
      const userTarget = Number((row as any).issued_to_staff_id || 0)
      if (!chemId || !userTarget || !scopedStaffIdSet.has(userTarget)) continue
      if (!activeStaffByChemical.has(chemId)) activeStaffByChemical.set(chemId, new Set<number>())
      activeStaffByChemical.get(chemId)?.add(userTarget)
    }

    const previousUsageByChemical = new Map<number, number>()
    for (const row of previousIssuances || []) {
      const chemId = Number((row as any).chemical_id || 0)
      const qty = Number((row as any).quantity_issued || 0)
      previousUsageByChemical.set(chemId, Number((previousUsageByChemical.get(chemId) || 0) + qty))
    }

    const weeksSpan = Math.max(1, days / 7)
    const staffPerformance = Array.from(staffMetrics.values()).map((row) => {
      row.chemicalsHandled = chemistryByStaff.get(row.userId)?.size || 0
      row.performanceScore = Number((
        (row.receivedActions * 2.2) +
        (row.issuedActions * 1.8) +
        (row.chemicalsHandled * 1.4) +
        (Math.min(100, row.quantityUsed / 10))
      ).toFixed(1))
      row.quantityIssued = Number(row.quantityIssued.toFixed(2))
      row.quantityUsed = Number(row.quantityUsed.toFixed(2))
      row.valueUsed = Number(row.valueUsed.toFixed(2))
      return row
    }).sort((a, b) => b.performanceScore - a.performanceScore)

    const chemicalUsage = Array.from(chemicalMap.values()).map((row) => {
      row.quantityUsed = Number(row.quantityUsed.toFixed(2))
      row.avgWeeklyUsage = Number((row.quantityUsed / weeksSpan).toFixed(2))
      row.previousPeriodUsage = Number((previousUsageByChemical.get(row.chemicalId) || 0).toFixed(2))
      const prev = row.previousPeriodUsage
      row.trendPercent = prev > 0
        ? Number((((row.quantityUsed - prev) / prev) * 100).toFixed(1))
        : (row.quantityUsed > 0 ? 100 : 0)
      row.activeStaff = activeStaffByChemical.get(row.chemicalId)?.size || 0
      return row
    }).sort((a, b) => b.quantityUsed - a.quantityUsed)

    const stockSignals = (stockRows || []).map((row: any) => {
      const current = Number(row.current_stock || 0)
      const reserved = Number(row.reserved_stock || 0)
      const minimum = Number(row.minimum_stock || 0)
      const maximum = Number(row.maximum_stock || 0)
      const available = Math.max(0, current - reserved)
      const chemicalId = Number(row.chemical_id || 0)
      const usage = chemicalUsage.find((item) => item.chemicalId === chemicalId)
      const avgWeeklyUsage = Number(usage?.avgWeeklyUsage || 0)
      const weeksOfCover = avgWeeklyUsage > 0 ? Number((available / avgWeeklyUsage).toFixed(1)) : null

      let status: 'critical' | 'warning' | 'healthy' = 'healthy'
      if (available <= minimum) status = 'critical'
      else if (available <= minimum * 1.25) status = 'warning'

      const recommendedRequestQty = Math.max(0, Number(((maximum || minimum * 2 || 0) - available).toFixed(1)))

      return {
        chemicalId,
        chemicalName: String(row.chemicals?.name || 'Unknown Chemical'),
        unit: String(row.chemicals?.measurement_unit || 'units'),
        locationId: Number(row.location_id || 0),
        locationName: locationNameById.get(Number(row.location_id || 0)) || `Location #${row.location_id}`,
        available: Number(available.toFixed(2)),
        reserved: Number(reserved.toFixed(2)),
        minimum,
        maximum,
        avgWeeklyUsage,
        weeksOfCover,
        recommendedRequestQty,
        status,
      }
    })
      .sort((a, b) => {
        const rank = { critical: 0, warning: 1, healthy: 2 }
        return rank[a.status] - rank[b.status]
      })

    const recommendations: Array<{
      priority: 'high' | 'medium' | 'low'
      title: string
      reason: string
      action: string
    }> = []

    for (const signal of stockSignals.filter((row) => row.status !== 'healthy').slice(0, 8)) {
      recommendations.push({
        priority: signal.status === 'critical' ? 'high' : 'medium',
        title: `${signal.chemicalName} at ${signal.locationName} needs replenishment`,
        reason: `Available stock is ${signal.available} ${signal.unit} against minimum ${signal.minimum} ${signal.unit}.`,
        action: `Request approximately ${signal.recommendedRequestQty} ${signal.unit} to restore safe operating level.`,
      })
    }

    for (const chemical of chemicalUsage.filter((row) => row.trendPercent >= 25).slice(0, 5)) {
      recommendations.push({
        priority: 'medium',
        title: `${chemical.chemicalName} usage is rising quickly`,
        reason: `Usage increased by ${chemical.trendPercent}% versus previous period.`,
        action: 'Approve proactive stock request and verify consumption justification with field teams.',
      })
    }

    const lowEngagementStaff = staffPerformance.filter((row) => row.receivedActions + row.issuedActions === 0).slice(0, 4)
    for (const member of lowEngagementStaff) {
      recommendations.push({
        priority: 'low',
        title: `${member.name} has no recorded usage activity`,
        reason: 'No issuance or receipt actions were captured for this period.',
        action: 'Confirm assignment status or provide refresher on proper issuance logging.',
      })
    }

    const totalUsageQty = Number(chemicalUsage.reduce((sum, row) => sum + row.quantityUsed, 0).toFixed(2))
    const totalUsageValue = Number(staffPerformance.reduce((sum, row) => sum + row.valueUsed, 0).toFixed(2))
    const activeStaff = staffPerformance.filter((row) => row.receivedActions + row.issuedActions > 0).length

    const weeklyStart = toDateString(startOfWeek(today))
    const weeklyEnd = toDateString(endOfWeek(today))

    if (period === 'weekly') {
      // Automatically persist weekly snapshots for RM/HOD intelligence tracking.
      await persistWeeklySnapshot({
        scope_user_id: userId,
        role_scope: roleScope,
        period,
        week_start_date: weeklyStart,
        week_end_date: weeklyEnd,
        payload: {
          meta: {
            scope: roleScope,
            from: currentStartStr,
            to: todayStr,
            generatedAt: new Date().toISOString(),
          },
          kpis: {
            totalUsageQty,
            totalUsageValue,
            activeStaff,
            totalChemicals: chemicalUsage.length,
            lowStockCount: stockSignals.filter((row) => row.status === 'critical').length,
            reorderDueCount: stockSignals.filter((row) => row.status !== 'healthy').length,
          },
        },
      })
    }

    const snapshotHistory = period === 'weekly'
      ? await getSnapshotHistory(userId, roleScope, period)
      : []
    const previousSnapshot = snapshotHistory.length > 1 ? snapshotHistory[1] : null
    const previousKpis = previousSnapshot?.payload?.kpis || {}

    const weekOverWeek = {
      usageQtyDelta: Number((totalUsageQty - Number(previousKpis.totalUsageQty || 0)).toFixed(2)),
      usageValueDelta: Number((totalUsageValue - Number(previousKpis.totalUsageValue || 0)).toFixed(2)),
      activeStaffDelta: Number(activeStaff - Number(previousKpis.activeStaff || 0)),
      reorderDelta: Number(stockSignals.filter((row) => row.status !== 'healthy').length - Number(previousKpis.reorderDueCount || 0)),
      baselineWeekStart: previousSnapshot?.week_start_date || null,
      baselineWeekEnd: previousSnapshot?.week_end_date || null,
    }

    return NextResponse.json({
      success: true,
      data: {
        meta: {
          scope: roleScope,
          period,
          from: currentStartStr,
          to: todayStr,
          generatedAt: new Date().toISOString(),
          locationCount: allowedLocationIds.length,
          staffCount: scopedStaff.length,
        },
        kpis: {
          totalUsageQty,
          totalUsageValue,
          activeStaff,
          totalChemicals: chemicalUsage.length,
          lowStockCount: stockSignals.filter((row) => row.status === 'critical').length,
          reorderDueCount: stockSignals.filter((row) => row.status !== 'healthy').length,
        },
        staffPerformance,
        chemicalUsage,
        stockSignals,
        recommendations: recommendations.slice(0, 10),
        weekOverWeek,
        snapshots: snapshotHistory.map((snap) => ({
          weekStart: snap.week_start_date,
          weekEnd: snap.week_end_date,
          kpis: snap.payload?.kpis || {},
          capturedAt: snap.created_at || null,
        })),
      },
    })
  } catch (error: any) {
    console.error('[reports/staff-intelligence] error:', error)
    return NextResponse.json({ error: error.message || 'Failed to generate staff intelligence report' }, { status: 500 })
  }
}
