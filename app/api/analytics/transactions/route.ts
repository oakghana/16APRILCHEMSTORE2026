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

    // Get receipts (incoming stock)
    let receiptsQuery = supabase
      .from('chemical_receipts')
      .select(`
        id,
        receipt_date,
        chemical_id,
        batch_number,
        quantity,
        unit_price,
        suppliers(name),
        chemicals(name),
        locations(name)
      `)
      .gte('receipt_date', startDateStr)
      .order('receipt_date', { ascending: false })

    if (location) {
      receiptsQuery = receiptsQuery.eq('location_id', parseInt(location))
    }

    // Get inspections with confirmations (verification)
    let inspectionsQuery = supabase
      .from('inspection_batches')
      .select(`
        id,
        created_at,
        batch_number,
        chemical_id,
        inspection_id,
        chemicals(name),
        inspection_confirmations(department, confirmed_at, staff(display_name))
      `)
      .gte('created_at', startDateStr)
      .order('created_at', { ascending: false })

    // Get issuances (outgoing stock)
    let issuancesQuery = supabase
      .from('store_issue_vouchers')
      .select(`
        id,
        issue_date,
        siv_number,
        issue_to_station,
        created_by_user_id,
        store_issue_voucher_items(
          quantity_issued,
          measurement_unit,
          rate,
          chemical_id,
          chemicals(name)
        ),
        locations(name),
        users(display_name)
      `)
      .gte('issue_date', startDateStr)
      .order('issue_date', { ascending: false })

    if (location) {
      issuancesQuery = issuancesQuery.eq('from_location_id', parseInt(location))
    }

    // Get stock movements (chemical_usage/adjustments)
    let movementsQuery = supabase
      .from('chemical_stock')
      .select(`
        id,
        chemical_id,
        location_id,
        current_stock,
        reserved_stock,
        last_updated,
        chemicals(name),
        locations(name)
      `)
      .gte('last_updated', startDateStr)
      .order('last_updated', { ascending: false })

    if (location) {
      movementsQuery = movementsQuery.eq('location_id', parseInt(location))
    }

    const [
      { data: receipts, error: receiptsError },
      { data: inspections, error: inspectionsError },
      { data: issuances, error: issuancesError },
      { data: movements, error: movementsError }
    ] = await Promise.all([
      receiptsQuery,
      inspectionsQuery,
      issuancesQuery,
      movementsQuery
    ])

    if (receiptsError || inspectionsError || issuancesError || movementsError) {
      throw new Error('Failed to fetch transaction data')
    }

    // Build transaction chain linking all movements
    const transactions = [
      ...( receipts || []).map((r: any) => ({
        id: `receipt-${r.id}`,
        type: 'RECEIPT',
        date: r.receipt_date,
        chemical: r.chemicals?.name || 'Unknown',
        chemicalId: r.chemical_id,
        quantity: r.quantity,
        unit: 'units',
        rate: r.unit_price,
        amount: r.quantity * r.unit_price,
        batchNumber: r.batch_number,
        location: r.locations?.name || 'Unknown',
        supplier: r.suppliers?.name || 'Unknown',
        status: 'COMPLETED',
        description: `Received ${r.quantity} units of ${r.chemicals?.name}`
      })),
      ...( inspections || []).map((insp: any) => ({
        id: `inspection-${insp.id}`,
        type: 'INSPECTION',
        date: insp.created_at,
        chemical: insp.chemicals?.name || 'Unknown',
        chemicalId: insp.chemical_id,
        quantity: 0,
        batchNumber: insp.batch_number,
        confirmations: insp.inspection_confirmations || [],
        status: insp.inspection_confirmations?.every((c: any) => c.confirmed_at) ? 'APPROVED' : 'PENDING',
        description: `Batch ${insp.batch_number} inspection`
      })),
      ...( issuances || []).map((siv: any) => ({
        id: `issuance-${siv.id}`,
        type: 'ISSUANCE',
        date: siv.issue_date,
        sivNumber: siv.siv_number,
        items: siv.store_issue_voucher_items || [],
        quantity: siv.store_issue_voucher_items?.reduce((sum: number, item: any) => sum + item.quantity_issued, 0) || 0,
        location: siv.locations?.name || 'Unknown',
        issuedTo: siv.issue_to_station || 'Unknown',
        issuedBy: siv.users?.display_name || 'Unknown',
        status: 'COMPLETED',
        description: `Issued to ${siv.issue_to_station || 'Unknown'}`
      }))
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

    // Calculate aggregates
    const totalReceived = (receipts || []).reduce((sum: number, r: any) => sum + (r.quantity || 0), 0)
    const totalIssuances = (issuances || []).reduce((sum: number, siv: any) => 
      sum + (siv.store_issue_voucher_items?.reduce((itemSum: number, item: any) => itemSum + item.quantity_issued, 0) || 0), 0)
    
    const currentLocations = movements || []
    const currentStock = currentLocations.reduce((sum: number, m: any) => sum + (m.current_stock || 0), 0)
    const reservedStock = currentLocations.reduce((sum: number, m: any) => sum + (m.reserved_stock || 0), 0)

    return NextResponse.json({
      success: true,
      data: {
        transactions,
        summary: {
          totalReceived,
          totalIssuances,
          currentStock,
          reservedStock,
          availableStock: currentStock - reservedStock,
          uniqueChemicals: new Set([
            ...( receipts || []).map(r => r.chemical_id),
            ...( issuances || []).map(siv => siv.store_issue_voucher_items?.map((item: any) => item.chemical_id)).flat()
          ]).size,
          transactionCount: transactions.length,
          dateRange: { from: startDateStr, to: new Date().toISOString().split('T')[0] }
        },
        locations: currentLocations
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
