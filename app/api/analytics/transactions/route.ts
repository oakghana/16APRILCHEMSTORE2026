import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const days = parseInt(searchParams.get('days') || '30')
    const location = searchParams.get('location')

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)
    const startDateStr = startDate.toISOString().split('T')[0]

    // Query 1: Chemical Receipts (incoming stock)
    let receiptsQuery = supabase
      .from('chemical_receipts')
      .select(`
        id,
        receipt_date,
        chemical_id,
        batch_number,
        number_of_units,
        unit_price,
        total_cost,
        siv_number,
        location_id,
        supplier_id,
        chemicals(id, name),
        locations(id, name),
        suppliers(id, name)
      `)
      .gte('receipt_date', startDateStr)
      .eq('is_deactivated', false)
      .order('receipt_date', { ascending: false })

    if (location) {
      receiptsQuery = receiptsQuery.eq('location_id', parseInt(location))
    }

    // Query 2: Inspection Confirmations (verification step)
    let confirmationsQuery = supabase
      .from('inspection_confirmations')
      .select(`
        id,
        confirmed_at,
        department,
        remarks,
        inspection_id,
        confirmed_by,
        qcc_users!inspection_confirmations_confirmed_by_fkey(id, full_name)
      `)
      .gte('confirmed_at', startDateStr)
      .not('confirmed_at', 'is', null)
      .order('confirmed_at', { ascending: false })

    // Query 3: Store Issue Vouchers (issuance documents)
    let vouchersQuery = supabase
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
        requisition_id,
        locations(id, name),
        qcc_users!store_issue_vouchers_new_issued_by_fkey(id, full_name)
      `)
      .gte('issued_at', startDateStr)
      .order('issued_at', { ascending: false })

    if (location) {
      vouchersQuery = vouchersQuery.eq('location_id', parseInt(location))
    }

    // Query 4: Staff Issuances (detailed issuance records with chemicals)
    let staffIssuancesQuery = supabase
      .from('staff_issuances')
      .select(`
        id,
        issue_date,
        siv_number,
        chemical_id,
        quantity_issued,
        quantity_remaining,
        measurement_unit,
        rate,
        amount_ghs,
        from_location_id,
        issue_to_station,
        issued_to_staff_id,
        issued_by_user_id,
        chemicals(id, name),
        from_location:locations!staff_issuances_from_location_id_fkey(id, name),
        issued_to:qcc_users!staff_issuances_issued_to_staff_id_fkey(id, full_name),
        issued_by:qcc_users!staff_issuances_issued_by_user_id_fkey(id, full_name)
      `)
      .gte('issue_date', startDateStr)
      .eq('is_deactivated', false)
      .order('issue_date', { ascending: false })

    if (location) {
      staffIssuancesQuery = staffIssuancesQuery.eq('from_location_id', parseInt(location))
    }

    // Query 5: Current Stock Levels
    let stockQuery = supabase
      .from('chemical_stock')
      .select(`
        id,
        chemical_id,
        location_id,
        current_stock,
        reserved_stock,
        last_updated,
        chemicals(id, name),
        locations(id, name)
      `)
      .order('location_id', { ascending: true })

    if (location) {
      stockQuery = stockQuery.eq('location_id', parseInt(location))
    }

    // Query 6: All locations for filtering
    const locationsQuery = supabase
      .from('locations')
      .select('id, name, type, parent_location_id')
      .eq('active', true)
      .order('name')

    // Execute all queries in parallel
    const [
      { data: receipts, error: receiptsError },
      { data: confirmations, error: confirmationsError },
      { data: vouchers, error: vouchersError },
      { data: staffIssuances, error: staffIssuancesError },
      { data: stockLevels, error: stockError },
      { data: allLocations, error: locationsError }
    ] = await Promise.all([
      receiptsQuery,
      confirmationsQuery,
      vouchersQuery,
      staffIssuancesQuery,
      stockQuery,
      locationsQuery
    ])

    if (receiptsError) console.error('[v0] Receipts error:', receiptsError)
    if (confirmationsError) console.error('[v0] Confirmations error:', confirmationsError)
    if (vouchersError) console.error('[v0] Vouchers error:', vouchersError)
    if (staffIssuancesError) console.error('[v0] Staff issuances error:', staffIssuancesError)
    if (stockError) console.error('[v0] Stock error:', stockError)

    // Build unified transaction list
    const transactions: any[] = []

    // Add receipts as RECEIPT transactions
    for (const r of (receipts || [])) {
      transactions.push({
        id: `receipt-${r.id}`,
        type: 'RECEIPT',
        date: r.receipt_date,
        chemical: r.chemicals?.name || 'Unknown Chemical',
        chemicalId: r.chemical_id,
        quantity: r.number_of_units || 0,
        unit: 'units',
        rate: r.unit_price || 0,
        amount: r.total_cost || 0,
        batchNumber: r.batch_number,
        location: r.locations?.name || 'Unknown',
        locationId: r.location_id,
        supplier: r.suppliers?.name || 'Unknown Supplier',
        reference: r.siv_number,
        status: 'COMPLETED',
        description: `Received ${r.number_of_units || 0} units from ${r.suppliers?.name || 'supplier'} at ${r.locations?.name || 'location'}`
      })
    }

    // Add confirmations as INSPECTION transactions
    for (const c of (confirmations || [])) {
      transactions.push({
        id: `inspection-${c.id}`,
        type: 'INSPECTION',
        date: c.confirmed_at,
        department: c.department,
        remarks: c.remarks,
        confirmedBy: c.qcc_users?.full_name || 'Unknown',
        inspectionId: c.inspection_id,
        status: 'APPROVED',
        description: `Batch confirmed by ${c.department || 'department'} - ${c.qcc_users?.full_name || 'inspector'}`
      })
    }

    // Add staff issuances as ISSUANCE transactions
    for (const si of (staffIssuances || [])) {
      transactions.push({
        id: `issuance-${si.id}`,
        type: 'ISSUANCE',
        date: si.issue_date,
        chemical: si.chemicals?.name || 'Unknown Chemical',
        chemicalId: si.chemical_id,
        quantity: si.quantity_issued || 0,
        remaining: si.quantity_remaining || 0,
        unit: si.measurement_unit || 'units',
        rate: si.rate || 0,
        amount: si.amount_ghs || 0,
        sivNumber: si.siv_number,
        fromLocation: si.from_location?.name || 'Unknown Source',
        fromLocationId: si.from_location_id,
        toStation: si.issue_to_station,
        issuedTo: si.issued_to?.full_name || 'Unknown Recipient',
        issuedBy: si.issued_by?.full_name || 'Unknown',
        status: 'COMPLETED',
        description: `Issued ${si.quantity_issued || 0} ${si.measurement_unit || 'units'} of ${si.chemicals?.name || 'chemical'} from ${si.from_location?.name || 'store'} to ${si.issue_to_station || 'destination'}`
      })
    }

    // Sort all transactions by date descending
    transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    // Calculate summary statistics
    const totalReceived = (receipts || []).reduce((sum, r) => sum + (r.number_of_units || 0), 0)
    const totalIssued = (staffIssuances || []).reduce((sum, si) => sum + (si.quantity_issued || 0), 0)
    const currentStock = (stockLevels || []).reduce((sum, s) => sum + (s.current_stock || 0), 0)
    const reservedStock = (stockLevels || []).reduce((sum, s) => sum + (s.reserved_stock || 0), 0)

    // Group stock by location for location breakdown
    const locationStockMap = new Map<number, any>()
    for (const stock of (stockLevels || [])) {
      const locId = stock.location_id
      if (!locationStockMap.has(locId)) {
        locationStockMap.set(locId, {
          location_id: locId,
          location_name: stock.locations?.name || 'Unknown',
          current_stock: 0,
          reserved_stock: 0,
          chemicals: []
        })
      }
      const loc = locationStockMap.get(locId)!
      loc.current_stock += stock.current_stock || 0
      loc.reserved_stock += stock.reserved_stock || 0
      loc.chemicals.push({
        chemical_id: stock.chemical_id,
        chemical_name: stock.chemicals?.name,
        current_stock: stock.current_stock,
        reserved_stock: stock.reserved_stock
      })
    }

    // Calculate issuances BY location (where stock went)
    const issuancesByDestination = new Map<string, number>()
    for (const si of (staffIssuances || [])) {
      const dest = si.issue_to_station || 'Unknown'
      issuancesByDestination.set(dest, (issuancesByDestination.get(dest) || 0) + (si.quantity_issued || 0))
    }

    // Calculate issuances FROM location (where stock came from)
    const issuancesBySource = new Map<string, number>()
    for (const si of (staffIssuances || [])) {
      const source = si.from_location?.name || 'Unknown'
      issuancesBySource.set(source, (issuancesBySource.get(source) || 0) + (si.quantity_issued || 0))
    }

    return NextResponse.json({
      success: true,
      data: {
        transactions,
        summary: {
          totalReceived,
          totalIssuances: totalIssued,
          currentStock,
          reservedStock,
          availableStock: Math.max(0, currentStock - reservedStock),
          uniqueChemicals: new Set([
            ...(receipts || []).map(r => r.chemical_id),
            ...(staffIssuances || []).map(si => si.chemical_id)
          ].filter(Boolean)).size,
          transactionCount: transactions.length,
          receiptCount: (receipts || []).length,
          inspectionCount: (confirmations || []).length,
          issuanceCount: (staffIssuances || []).length,
          voucherCount: (vouchers || []).length,
          dateRange: { 
            from: startDateStr, 
            to: new Date().toISOString().split('T')[0] 
          }
        },
        locations: Array.from(locationStockMap.values()),
        allLocations: allLocations || [],
        issuancesByDestination: Object.fromEntries(issuancesByDestination),
        issuancesBySource: Object.fromEntries(issuancesBySource),
        rawCounts: {
          receipts: (receipts || []).length,
          confirmations: (confirmations || []).length,
          vouchers: (vouchers || []).length,
          staffIssuances: (staffIssuances || []).length,
          stockRecords: (stockLevels || []).length
        }
      }
    }, { status: 200 })
  } catch (error) {
    console.error('[v0] Analytics transactions error:', error)
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    )
  }
}
