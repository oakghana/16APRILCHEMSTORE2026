import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

/**
 * GET /api/stock/availability
 * 
 * Returns stock availability information for approvers' decision-making.
 * Shows:
 * - current_stock: Physical stock at location
 * - reserved_stock: Approved but not yet issued quantities
 * - available_for_approval: current_stock - reserved_stock (what can still be approved)
 * - pending_requisitions: Quantities in pending requisitions (not yet approved)
 * 
 * Query params:
 * - locationId: Location to check stock
 * - chemicalIds: Comma-separated chemical IDs (optional)
 */
export async function GET(req: Request) {
  const supabase = getAdmin()
  try {
    const { searchParams } = new URL(req.url)
    const locationId = searchParams.get('locationId')
    const chemicalIdsParam = searchParams.get('chemicalIds')

    if (!locationId) {
      return NextResponse.json(
        { error: 'locationId is required' },
        { status: 400 }
      )
    }

    const chemicalIds = chemicalIdsParam 
      ? chemicalIdsParam.split(',').map(Number).filter(Boolean)
      : null

    // Get stock levels at the location
    let stockQuery = supabase
      .from('chemical_stock')
      .select(`
        chemical_id,
        current_stock,
        reserved_stock,
        approval_stock,
        minimum_stock,
        maximum_stock,
        chemicals(id, name, measurement_unit)
      `)
      .eq('location_id', Number(locationId))

    if (chemicalIds && chemicalIds.length > 0) {
      stockQuery = stockQuery.in('chemical_id', chemicalIds)
    }

    const { data: stockData, error: stockError } = await stockQuery

    if (stockError) {
      console.error('[v0] Error fetching stock:', stockError)
      return NextResponse.json(
        { error: 'Error fetching stock data' },
        { status: 500 }
      )
    }

    // Get pending (unapproved) requisition quantities for these chemicals
    const targetChemicalIds = chemicalIds || stockData?.map(s => s.chemical_id) || []
    
    let pendingQty: Record<number, number> = {}
    if (targetChemicalIds.length > 0) {
      const { data: pendingReqs } = await supabase
        .from('requisition_items')
        .select(`
          chemical_id,
          quantity_figures,
          chemical_requisitions!inner(id, status, location_id)
        `)
        .in('chemical_id', targetChemicalIds)
        .eq('chemical_requisitions.location_id', Number(locationId))
        .in('chemical_requisitions.status', ['pending', 'district_approved', 'zonal_approved', 'regional_approved', 'hod_approved', 'ho_approved', 'account_approved'])

      pendingReqs?.forEach((req: any) => {
        pendingQty[req.chemical_id] = (pendingQty[req.chemical_id] || 0) + (req.quantity_figures || 0)
      })
    }

    // Build response with availability calculations
    const availability = (stockData || []).map((stock: any) => {
      const currentStock = stock.current_stock || 0
      const reservedStock = stock.reserved_stock || 0
      const approvalStock = stock.approval_stock || 0
      const pendingRequisitions = pendingQty[stock.chemical_id] || 0
      const availableForApproval = Math.max(0, currentStock - reservedStock)
      const availableForIssuance = Math.max(0, currentStock - reservedStock)

      return {
        chemical_id: stock.chemical_id,
        chemical_name: stock.chemicals?.name || `Chemical #${stock.chemical_id}`,
        measurement_unit: stock.chemicals?.measurement_unit || 'units',
        current_stock: currentStock,
        reserved_stock: reservedStock,
        approval_stock: approvalStock,
        available_for_approval: availableForApproval,
        available_for_issuance: availableForIssuance,
        pending_requisitions: pendingRequisitions,
        minimum_stock: stock.minimum_stock,
        maximum_stock: stock.maximum_stock,
        stock_status: getStockStatus(currentStock, reservedStock, stock.minimum_stock)
      }
    })

    return NextResponse.json({
      success: true,
      location_id: Number(locationId),
      availability,
      summary: {
        total_chemicals: availability.length,
        critical_stock: availability.filter((a: any) => a.stock_status === 'critical').length,
        low_stock: availability.filter((a: any) => a.stock_status === 'low').length,
        adequate_stock: availability.filter((a: any) => a.stock_status === 'adequate').length
      }
    })
  } catch (error: any) {
    console.error('[v0] Stock availability error:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: error.message },
      { status: 500 }
    )
  }
}

function getStockStatus(current: number, reserved: number, minimum: number | null): string {
  const available = current - reserved
  if (available <= 0) return 'critical'
  if (minimum && available <= minimum) return 'low'
  return 'adequate'
}
