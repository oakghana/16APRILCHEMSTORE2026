import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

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

    // Add cache headers for better performance
    const response = NextResponse.json({ data: data || [], count: count || 0 })
    response.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120')
    response.headers.set('X-Response-Time', new Date().toISOString())
    
    return response
  } catch (error: any) {
    console.error('[requisitions/list] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
