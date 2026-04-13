import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function GET(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { searchParams } = new URL(req.url)
    const userId = searchParams.get('userId')
    const roleHOTracker = searchParams.get('hoTracker') === 'true'
    const scope = searchParams.get('scope')
    const locationId = searchParams.get('locationId')
    const locationIdNumber = locationId ? parseInt(locationId, 10) : null

    const baseSelect = `
        id,
        requisition_number,
        status,
        created_at,
        updated_at,
        department,
        officer_name,
        location_id,
        requested_by,
        target_store_id,
        purpose,
        notes,
        regional_store_keeper_id,
        district_store_keeper_id,
        qcc_locations!chemical_requisitions_location_id_fkey(name, type),
        qcc_users!chemical_requisitions_requested_by_fkey(full_name, email),
        requisition_items (
          id,
          chemical_id,
          quantity_figures,
          stock_on_hand,
          unit_rate,
          amount_ghc,
          amount_gp,
          batch_number,
          chemical:chemical_id (
            id,
            name,
            measurement_unit,
            safety_notes
          )
        )
      `

    const fallbackSelect = `
        id,
        requisition_number,
        status,
        created_at,
        updated_at,
        department,
        officer_name,
        location_id,
        requested_by,
        target_store_id,
        purpose,
        notes,
        regional_store_keeper_id,
        district_store_keeper_id,
        qcc_locations!chemical_requisitions_location_id_fkey(name, type),
        qcc_users!chemical_requisitions_requested_by_fkey(full_name, email),
        requisition_items (
          id,
          chemical_id,
          quantity_figures,
          stock_on_hand,
          unit_rate,
          amount_ghc,
          amount_gp,
          batch_number,
          chemical:chemical_id (
            id,
            name,
            measurement_unit
          )
        )
      `

    const limitCount = scope === 'nationwide' || scope === 'location' || roleHOTracker ? 500 : 50

    const applyScope = (query: any) => {
      let scoped = query.order('created_at', { ascending: false }).limit(limitCount)

      if (scope === 'location' && locationIdNumber) {
        scoped = scoped.eq('location_id', locationIdNumber)
      } else if (scope === 'nationwide') {
        // No filter
      } else if (!roleHOTracker && userId) {
        scoped = scoped.eq('requested_by', parseInt(userId, 10))
      }

      return scoped
    }

    let query = applyScope(
      supabaseAdmin
        .from('chemical_requisitions')
        .select(baseSelect, { count: 'exact' })
    )

    let { data, error, count } = await query

    if (error) {
      // Fallback for environments where some joined columns don't exist yet.
      const fallbackQuery = applyScope(
        supabaseAdmin
          .from('chemical_requisitions')
          .select(fallbackSelect, { count: 'exact' })
      )
      const fallbackResult = await fallbackQuery
      data = fallbackResult.data
      error = fallbackResult.error
      count = fallbackResult.count
    }

    if (error) throw error

    const requisitions = data || []
    const requisitionIds = requisitions.map((row: any) => Number(row.id)).filter(Boolean)
    const requisitionNumbers = requisitions
      .map((row: any) => String(row.requisition_number || '').trim())
      .filter(Boolean)

    let vouchersByReqId = new Map<number, any[]>()
    let staffStatusByReqNumber = new Map<string, string[]>()

    if (requisitionIds.length > 0) {
      const { data: voucherRows } = await supabaseAdmin
        .from('store_issue_vouchers_new')
        .select('requisition_id, received_at')
        .in('requisition_id', requisitionIds)

      for (const voucher of voucherRows || []) {
        const key = Number((voucher as any).requisition_id)
        const list = vouchersByReqId.get(key) || []
        list.push(voucher)
        vouchersByReqId.set(key, list)
      }
    }

    if (requisitionNumbers.length > 0) {
      const { data: staffRows } = await supabaseAdmin
        .from('staff_issuances')
        .select('requisition_number, status')
        .in('requisition_number', requisitionNumbers)
        .eq('is_deactivated', false)

      for (const row of staffRows || []) {
        const key = String((row as any).requisition_number || '').trim()
        const list = staffStatusByReqNumber.get(key) || []
        list.push(String((row as any).status || '').toLowerCase())
        staffStatusByReqNumber.set(key, list)
      }
    }

    const enrichedRows = requisitions.map((row: any) => {
      const reqId = Number(row.id)
      const reqNumber = String(row.requisition_number || '').trim()
      const voucherRows = vouchersByReqId.get(reqId) || []
      const staffStatuses = staffStatusByReqNumber.get(reqNumber) || []

      const voucherConfirmed = voucherRows.some((voucher: any) => !!voucher.received_at)
      const staffConfirmed = staffStatuses.some((status) => ['received', 'in_use', 'confirmed'].includes(status))

      return {
        ...row,
        receipt_confirmed: voucherConfirmed || staffConfirmed,
      }
    })

    const response = NextResponse.json({ data: enrichedRows, count: count || 0 })
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
    response.headers.set('X-Response-Time', new Date().toISOString())
    
    return response
  } catch (error: any) {
    console.error('[requisitions/list] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
