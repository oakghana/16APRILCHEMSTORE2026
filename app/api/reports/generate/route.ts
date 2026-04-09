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
    const userIdParam = searchParams.get('userId')

    const supabase = await createClient()

    // Get current authenticated user when available
    const { data: { user: authUser } } = await supabase.auth.getUser()

    // Resolve app user context from (1) explicit userId param, (2) auth user id, (3) auth user email
    if (!authUser && !userIdParam) {
      return NextResponse.json({ error: 'Unauthorized. Missing auth session and userId parameter.' }, { status: 401 })
    }

    let userData: any = null

    if (userIdParam) {
      const { data, error } = await supabase
        .from('qcc_users')
        .select('id, location_id, region_id, role_id, email, user_roles(name)')
        .eq('id', userIdParam)
        .maybeSingle()

      if (error) {
        return NextResponse.json({ error: 'Failed to resolve user context', details: error.message }, { status: 500 })
      }
      userData = data
    }

    if (!userData && authUser?.id) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, location_id, region_id, role_id, email, user_roles(name)')
        .eq('id', authUser.id)
        .maybeSingle()

      userData = data
    }

    if (!userData && authUser?.email) {
      const { data } = await supabase
        .from('qcc_users')
        .select('id, location_id, region_id, role_id, email, user_roles(name)')
        .eq('email', authUser.email)
        .maybeSingle()

      userData = data
    }

    if (!userData) {
      return NextResponse.json({ error: 'User context not found for report access' }, { status: 404 })
    }

    // Determine user's data scope and role
    const roleName = (userData.user_roles as any)?.name || ''
    const isHeadOfficeUser = ['Admin', 'Head Office Central Stores Keeper'].includes(roleName)
    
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
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `, { count: 'exact' })

      // Apply location filter based on user role
      if (!isHeadOfficeUser) {
        // Regional/District users see only their location
        query = query.eq('location_id', userData.location_id)
      } else if (location && location !== 'all') {
        // Head Office users can filter by specific location
        query = query.eq('location_id', location)
      }

      if (chemical && chemical !== 'all') {
        // Filter by chemical name
        const { data: chemData } = await supabase
          .from('chemicals')
          .select('id')
          .ilike('name', `%${chemical}%`)
          .limit(1)

        if (chemData && chemData.length > 0) {
          query = query.eq('chemical_id', chemData[0].id)
        } else {
          return NextResponse.json({
            records: [],
            count: 0,
            reportType,
          })
        }
      }

      const { data: stockData, error } = await query

      if (error) {
        console.error('[v0] Stock levels query error:', error)
        return NextResponse.json({ error: 'Failed to fetch stock levels', details: error.message }, { status: 500 })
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
          chemicals(name, measurement_unit),
          from_location_id,
          to_location_id,
          qcc_locations_from:qcc_locations!staff_issuances_from_location_id_fkey(name),
          qcc_locations_to:qcc_locations!staff_issuances_to_location_id_fkey(name),
          quantity_issued,
          rate,
          amount_ghs,
          siv_number,
          created_at
        `, { count: 'exact' })
        .order('created_at', { ascending: false })

      // Apply date filters
      if (dateFrom) {
        query = query.gte('created_at', `${dateFrom}T00:00:00`)
      }
      if (dateTo) {
        query = query.lte('created_at', `${dateTo}T23:59:59`)
      }

      // Apply location filter based on user role
      if (!isHeadOfficeUser) {
        // Regional/District users see only their location's issuances
        query = query.or(`from_location_id.eq.${userData.location_id},to_location_id.eq.${userData.location_id}`)
      } else if (location && location !== 'all') {
        // Head Office users can filter by specific location
        query = query.or(`from_location_id.eq.${location},to_location_id.eq.${location}`)
      }

      const { data: issuanceData, error } = await query

      if (error) {
        console.error('[v0] Issuance query error:', error)
        return NextResponse.json({ error: 'Failed to fetch issuances', details: error.message }, { status: 500 })
      }

      const issuanceRows = issuanceData || []
      const chemicalIds = Array.from(new Set(issuanceRows.map((item: any) => Number(item.chemical_id)).filter(Boolean)))
      const fromLocationIds = Array.from(new Set(issuanceRows.map((item: any) => Number(item.from_location_id)).filter(Boolean)))

      const [receiptMetaRes, prepRateRes] = await Promise.all([
        chemicalIds.length > 0
          ? supabase
              .from('chemical_receipts')
              .select('chemical_id, location_id, supplier_id, suppliers(name), expiry_date, unit_price, batch_number, receipt_date, created_at')
              .in('chemical_id', chemicalIds)
              .in('location_id', fromLocationIds.length ? fromLocationIds : [0])
              .order('receipt_date', { ascending: false })
          : Promise.resolve({ data: [], error: null } as any),
        chemicalIds.length > 0
          ? supabase
              .from('preparation_rates')
              .select('chemical_id, preparation_rate, rate_unit, status, created_at')
              .in('chemical_id', chemicalIds)
              .eq('status', 'confirmed')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null } as any),
      ])

      const receiptMetaByKey = new Map<string, any>()
      const receiptMetaByChemical = new Map<number, any>()
      for (const row of receiptMetaRes.data || []) {
        const chemId = Number((row as any).chemical_id || 0)
        const locId = Number((row as any).location_id || 0)
        const key = `${chemId}:${locId}`
        if (!receiptMetaByKey.has(key)) {
          receiptMetaByKey.set(key, row)
        }
        if (chemId && !receiptMetaByChemical.has(chemId)) {
          receiptMetaByChemical.set(chemId, row)
        }
      }

      const prepByChemical = new Map<number, any>()
      for (const row of prepRateRes.data || []) {
        const chemId = Number((row as any).chemical_id || 0)
        if (chemId && !prepByChemical.has(chemId)) {
          prepByChemical.set(chemId, row)
        }
      }

      records = issuanceRows.map((item: any) => {
        const chemId = Number(item.chemical_id || 0)
        const fromLocId = Number(item.from_location_id || 0)
        const receiptMeta =
          receiptMetaByKey.get(`${chemId}:${fromLocId}`) ||
          receiptMetaByChemical.get(chemId) ||
          null
        const prepMeta = prepByChemical.get(chemId) || null

        const unitPrice = Number(item.rate || receiptMeta?.unit_price || 0)

        return {
          id: item.id,
          chemical: item.chemicals?.name || 'Unknown',
          chemical_name: item.chemicals?.name || 'Unknown',
          fromLocation: item.qcc_locations_from?.name || 'Unknown',
          toLocation: item.qcc_locations_to?.name || 'Unknown',
          quantity: Number(item.quantity_issued || 0),
          unit: item.chemicals?.measurement_unit || 'units',
          unit_price: unitPrice,
          unitPrice,
          amount: Number(item.amount_ghs || unitPrice * Number(item.quantity_issued || 0)),
          amount_ghs: Number(item.amount_ghs || unitPrice * Number(item.quantity_issued || 0)),
          supplier: receiptMeta?.suppliers?.name || 'Unknown Supplier',
          supplier_name: receiptMeta?.suppliers?.name || 'Unknown Supplier',
          expiry_date: receiptMeta?.expiry_date || null,
          batch_number: receiptMeta?.batch_number || null,
          preparation_rate: Number(prepMeta?.preparation_rate || 0),
          rate_unit: prepMeta?.rate_unit || item.chemicals?.measurement_unit || 'units',
          reference: item.siv_number || '-',
          date: new Date(item.created_at).toLocaleDateString('en-GB'),
        }
      })
    } else if (reportType === 'receipt') {
      // Build receipt query
      let query = supabase
        .from('chemical_receipts')
        .select(`
          id,
          chemical_id,
          chemicals(name, measurement_unit),
          supplier_id,
          suppliers(name),
          location_id,
          qcc_locations(name),
          batch_number,
          number_of_units,
          unit_price,
          total_cost,
          receipt_date,
          received_by,
          created_at
        `, { count: 'exact' })
        .order('created_at', { ascending: false })

      // Apply date filters
      if (dateFrom) {
        query = query.gte('receipt_date', dateFrom)
      }
      if (dateTo) {
        query = query.lte('receipt_date', dateTo)
      }

      // Apply location filter based on user role
      if (!isHeadOfficeUser) {
        // Regional/District users see only their location's receipts
        query = query.eq('location_id', userData.location_id)
      } else if (location && location !== 'all') {
        // Head Office users can filter by specific location
        query = query.eq('location_id', location)
      }

      if (chemical && chemical !== 'all') {
        // Filter by chemical name
        const { data: chemData } = await supabase
          .from('chemicals')
          .select('id')
          .ilike('name', `%${chemical}%`)
          .limit(1)

        if (chemData && chemData.length > 0) {
          query = query.eq('chemical_id', chemData[0].id)
        }
      }

      const { data: receiptData, error } = await query

      if (error) {
        console.error('[v0] Receipt query error:', error)
        return NextResponse.json({ error: 'Failed to fetch receipts', details: error.message }, { status: 500 })
      }

      records = (receiptData || []).map((item: any) => ({
        id: item.id,
        chemical: item.chemicals?.name || 'Unknown',
        chemical_name: item.chemicals?.name || 'Unknown',
        supplier: item.suppliers?.name || 'Unknown',
        supplier_name: item.suppliers?.name || 'Unknown',
        location: item.qcc_locations?.name || 'Unknown',
        location_name: item.qcc_locations?.name || 'Unknown',
        batchNumber: item.batch_number,
        batch_number: item.batch_number,
        quantity: item.number_of_units,
        number_of_units: item.number_of_units,
        unitPrice: item.unit_price || 0,
        unit_price: item.unit_price || 0,
        totalCost: item.total_cost || 0,
        total_cost: item.total_cost || 0,
        unit: item.chemicals?.measurement_unit || 'units',
        receiptDate: new Date(item.receipt_date).toLocaleDateString('en-GB'),
        receipt_date: new Date(item.receipt_date).toLocaleDateString('en-GB'),
        date: new Date(item.receipt_date).toLocaleDateString('en-GB'),
      }))
    } else if (reportType === 'allocations') {
      // Build allocations query
      let query = supabase
        .from('staff_chemical_allocations')
        .select(`
          id,
          staff_id,
          users(first_name, last_name),
          chemical_id,
          chemicals(name, measurement_unit),
          location_id,
          qcc_locations(name),
          quantity_allocated,
          status,
          created_at
        `, { count: 'exact' })
        .order('created_at', { ascending: false })

      // Apply location filter based on user role
      if (!isHeadOfficeUser) {
        // Regional/District users see only their location's allocations
        query = query.eq('location_id', userData.location_id)
      } else if (location && location !== 'all') {
        // Head Office users can filter by specific location
        query = query.eq('location_id', location)
      }

      if (chemical && chemical !== 'all') {
        // Filter by chemical name
        const { data: chemData } = await supabase
          .from('chemicals')
          .select('id')
          .ilike('name', `%${chemical}%`)
          .limit(1)

        if (chemData && chemData.length > 0) {
          query = query.eq('chemical_id', chemData[0].id)
        }
      }

      const { data: allocData, error } = await query

      if (error) {
        console.error('[v0] Allocations query error:', error)
        return NextResponse.json({ error: 'Failed to fetch allocations', details: error.message }, { status: 500 })
      }

      records = (allocData || []).map((item: any) => ({
        id: item.id,
        staff: `${item.users?.first_name} ${item.users?.last_name}`.trim() || 'Unknown',
        chemical: item.chemicals?.name || 'Unknown',
        chemical_name: item.chemicals?.name || 'Unknown',
        location: item.qcc_locations?.name || 'Unknown',
        quantity: item.quantity_allocated,
        unit: item.chemicals?.measurement_unit || 'units',
        status: item.status || 'Active',
        date: new Date(item.created_at).toLocaleDateString('en-GB'),
      }))
    }

    return NextResponse.json({
      records,
      count: records.length,
      reportType,
      isHeadOfficeUser,
    })
  } catch (error) {
    console.error('[v0] Reports generation error:', error)
    return NextResponse.json({ error: 'Internal server error', details: (error as any).message }, { status: 500 })
  }
}
