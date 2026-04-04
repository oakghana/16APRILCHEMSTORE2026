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

    let query = supabaseAdmin
      .from('chemical_requisitions')
      .select(`
        id,
        requisition_number,
        status,
        created_at,
        department,
        officer_name,
        location_id,
        requested_by,
        target_store_id,
        regional_store_keeper_id,
        district_store_keeper_id,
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
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(roleHOTracker ? 100 : 20)

    // Non-HO roles only see their own requisitions
    if (!roleHOTracker && userId) {
      query = query.eq('requested_by', parseInt(userId, 10))
    }

    const { data, error, count } = await query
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
