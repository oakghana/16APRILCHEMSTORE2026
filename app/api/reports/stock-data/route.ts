import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const reportType = searchParams.get('reportType') || 'balance'
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const locationId = searchParams.get('location')
    const chemicalId = searchParams.get('chemical')
    const userIdParam = searchParams.get('userId')

    const supabase = await createClient()

    // Get current authenticated user
    const { data: { user: authUser } } = await supabase.auth.getUser()

    if (!authUser && !userIdParam) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Resolve user context
    let userData: any = null

    if (userIdParam) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, location_id, region_id, role_id, user_roles(name)')
        .eq('id', userIdParam)
        .maybeSingle()
      userData = data
    } else if (authUser?.id) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, location_id, region_id, role_id, user_roles(name)')
        .eq('id', authUser.id)
        .maybeSingle()
      userData = data
    }

    if (!userData) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const roleName = String((userData.user_roles as any)?.name || '')
    const roleNameLower = roleName.toLowerCase()
    const isHeadOfficeUser = ['Admin', 'Head Office Central Stores Keeper'].includes(roleName)
    const isRegionalRole = roleNameLower.includes('regional')
    const isZonalRole = roleNameLower.includes('zonal')

    // Determine location filter by role scope.
    let locationFilter: number[] = []
    if (locationId && locationId !== 'all') {
      locationFilter = [parseInt(locationId)]
    } else if (isHeadOfficeUser) {
      locationFilter = []
    } else if (isRegionalRole) {
      let regionId = userData.region_id
      if (!regionId && userData.location_id) {
        const { data: locData } = await supabase
          .from('qcc_locations')
          .select('region_id')
          .eq('id', userData.location_id)
          .maybeSingle()
        regionId = (locData as any)?.region_id ?? null
      }

      if (regionId) {
        const { data: regionLocations } = await supabase
          .from('qcc_locations')
          .select('id')
          .eq('region_id', regionId)
          .eq('active', true)
        locationFilter = (regionLocations || []).map((row: any) => Number(row.id)).filter(Boolean)
      }

      if (locationFilter.length === 0 && userData.location_id) {
        locationFilter = [Number(userData.location_id)]
      }
    } else if (isZonalRole) {
      let zoneId = (userData as any).zone_id
      if (!zoneId && userData.location_id) {
        const { data: locData } = await supabase
          .from('qcc_locations')
          .select('zone_id')
          .eq('id', userData.location_id)
          .maybeSingle()
        zoneId = (locData as any)?.zone_id ?? null
      }

      if (zoneId) {
        const { data: zoneLocations } = await supabase
          .from('qcc_locations')
          .select('id')
          .eq('zone_id', zoneId)
          .eq('active', true)
        locationFilter = (zoneLocations || []).map((row: any) => Number(row.id)).filter(Boolean)
      }

      if (locationFilter.length === 0 && userData.location_id) {
        locationFilter = [Number(userData.location_id)]
      }
    } else {
      locationFilter = userData.location_id ? [Number(userData.location_id)] : []
    }

    let data: any[] = []
    let summary: any = {}

    if (reportType === 'balance') {
      // Stock Balance Report
      let query = supabase
        .from('chemical_stock')
        .select(`
          id,
          current_stock,
          reserved_stock,
          minimum_stock,
          maximum_stock,
          last_updated,
          location_id,
          chemical_id,
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `)

      // Apply location filter
      if (locationFilter.length > 0) {
        query = query.in('location_id', locationFilter)
      }

      // Apply chemical filter
      if (chemicalId && chemicalId !== 'all') {
        query = query.eq('chemical_id', parseInt(chemicalId))
      }

      const { data: stocks, error } = await query.order('current_stock', { ascending: false })

      if (error) {
        console.error('[v0] Error fetching stock balance:', error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
      }

      const stockKeys = Array.from(
        new Set((stocks || []).map((stock: any) => `${stock.location_id}:${stock.chemical_id}`))
      )

      const latestBatchByKey = new Map<string, string>()
      const latestReferenceByKey = new Map<string, string>()
      if (stockKeys.length > 0) {
        const locationIds = Array.from(new Set((stocks || []).map((stock: any) => stock.location_id).filter(Boolean)))
        const chemicalIds = Array.from(new Set((stocks || []).map((stock: any) => stock.chemical_id).filter(Boolean)))

        if (locationIds.length > 0 && chemicalIds.length > 0) {
          const { data: receiptRows } = await supabase
            .from('chemical_receipts')
            .select('location_id, chemical_id, batch_number, receipt_date, created_at')
            .in('location_id', locationIds)
            .in('chemical_id', chemicalIds)
            .not('batch_number', 'is', null)
            .order('receipt_date', { ascending: false })
            .order('created_at', { ascending: false })

          for (const row of receiptRows || []) {
            const key = `${row.location_id}:${row.chemical_id}`
            if (!latestBatchByKey.has(key)) {
              latestBatchByKey.set(key, String((row as any).batch_number || '').trim())
            }
          }

          // Fallback reference for non-HO tracking when batch is unavailable at receiving locations.
          const { data: issuanceRows } = await supabase
            .from('chemical_issuances')
            .select('to_location_id, chemical_id, requisition_number, waybill_number, issuance_date, created_at, confirmed')
            .in('to_location_id', locationIds)
            .in('chemical_id', chemicalIds)
            .eq('is_deactivated', false)
            .order('issuance_date', { ascending: false })
            .order('created_at', { ascending: false })

          for (const row of issuanceRows || []) {
            const key = `${(row as any).to_location_id}:${(row as any).chemical_id}`
            if (latestReferenceByKey.has(key)) continue

            // Prefer requisition number, then waybill as traceable references.
            const reference =
              String((row as any).requisition_number || '').trim() ||
              String((row as any).waybill_number || '').trim()

            if (reference) {
              latestReferenceByKey.set(key, reference)
            }
          }
        }
      }

      data = (stocks || []).map((stock: any) => ({
        id: stock.id,
        location: stock.qcc_locations?.name || 'Unknown',
        chemical: stock.chemicals?.name || 'Unknown',
        batchNumber:
          latestBatchByKey.get(`${stock.location_id}:${stock.chemical_id}`) ||
          latestReferenceByKey.get(`${stock.location_id}:${stock.chemical_id}`) ||
          '-',
        unit: stock.chemicals?.measurement_unit || '',
        currentStock: stock.current_stock || 0,
        minimumStock: stock.minimum_stock || 0,
        maximumStock: stock.maximum_stock || 0,
        reservedStock: stock.reserved_stock || 0,
        availableStock: Math.max(0, (stock.current_stock || 0) - (stock.reserved_stock || 0)),
        lastUpdated: stock.last_updated || new Date().toISOString(),
      }))

      // Calculate summary
      const lowStockItems = data.filter(d => d.currentStock <= d.minimumStock).length
      const uniqueLocations = new Set(data.map(d => d.location)).size
      const uniqueChemicals = new Set(data.map(d => d.chemical)).size

      summary = {
        totalChemicals: uniqueChemicals,
        totalLocations: uniqueLocations,
        lowStockItems,
        totalStockValue: data.reduce((sum, d) => sum + (d.currentStock * 100), 0), // Placeholder calculation
        recentTransactions: 0,
      }
    } else {
      // Transaction reports (receipt, issuance, usage)
      const tableName =
        reportType === 'receipt' ? 'chemical_receipts'
          : reportType === 'issuance' ? 'chemical_issuances'
            : 'chemical_usage'

      let selectFields = '*'
      if (tableName === 'chemical_receipts') {
        selectFields = `
          id,
          receipt_date,
          number_of_units,
          unit_type,
          location_id,
          chemical_id,
          supplier_id,
          batch_number,
          chemicals(name, measurement_unit),
          qcc_locations(name),
          suppliers(name)
        `
      } else if (tableName === 'chemical_issuances') {
        selectFields = `
          id,
          issuance_date,
          number_of_units,
          unit_type,
          to_location_id,
          chemical_id,
          issued_to,
          batch_number,
          requisition_number,
          waybill_number,
          chemicals(name, measurement_unit)
        `
      } else if (tableName === 'chemical_usage') {
        selectFields = `
          id,
          usage_date,
          quantity_used,
          issuance_id,
          staff_id,
          notes
        `
      }

      let query = supabase.from(tableName).select(selectFields)

      // Apply location filter (use appropriate location column based on table)
      if (locationFilter.length > 0) {
        if (tableName === 'chemical_issuances') {
          query = query.in('to_location_id', locationFilter)
        } else if (tableName === 'chemical_receipts') {
          query = query.in('location_id', locationFilter)
        }
        // Note: chemical_usage doesn't have location_id, filtering is done via issuance relationship
      }

      // Apply chemical filter
      if (chemicalId && chemicalId !== 'all') {
        query = query.eq('chemical_id', parseInt(chemicalId))
      }

      // Apply date filters
      const dateColumn = tableName === 'chemical_receipts' ? 'receipt_date'
        : tableName === 'chemical_issuances' ? 'issuance_date'
          : 'usage_date'

      if (dateFrom) {
        query = query.gte(dateColumn, dateFrom)
      }
      if (dateTo) {
        query = query.lte(dateColumn, dateTo)
      }

      const { data: transactions, error } = await query.order(dateColumn, { ascending: false })

      if (error) {
        console.error(`[v0] Error fetching ${reportType} data:`, error)
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
      }

      // Transform transaction data
      data = (transactions || []).map((txn: any) => {
        const baseData = {
          id: txn.id,
          date: tableName === 'chemical_receipts' ? txn.receipt_date
            : tableName === 'chemical_issuances' ? txn.issuance_date
              : txn.usage_date,
          type: tableName === 'chemical_receipts' ? 'RECEIPT'
            : tableName === 'chemical_issuances' ? 'ISSUANCE'
              : 'USAGE',
          chemical: txn.chemicals?.name || 'Unknown',
          batchNumber: txn.batch_number || txn.requisition_number || txn.waybill_number || '-',
          location: tableName === 'chemical_issuances' ? 'N/A' : txn.qcc_locations?.name || 'Unknown',
          unit: txn.chemicals?.measurement_unit || txn.unit_type || '',
          quantity: tableName === 'chemical_usage' ? txn.quantity_used 
            : tableName === 'chemical_receipts' ? txn.number_of_units
              : txn.number_of_units || 0,
          reference: txn.batch_number || txn.requisition_number || txn.waybill_number || '',
          notes: txn.notes || txn.issued_to || txn.suppliers?.name || '',
        }
        return baseData
      })

      summary = {
        totalChemicals: new Set(data.map(d => d.chemical)).size,
        totalLocations: new Set(data.map(d => d.location)).size,
        lowStockItems: 0,
        totalStockValue: 0,
        recentTransactions: data.length,
      }
    }

    return NextResponse.json({
      success: true,
      data,
      summary,
    })
  } catch (error) {
    console.error('[v0] Stock reports API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
