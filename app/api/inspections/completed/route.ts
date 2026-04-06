import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  try {
    console.log('[v0] /api/inspections/completed called')
    
    // Use service-role key to bypass RLS
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    console.log('[v0] Fetching COMPLETED inspection_requests from Supabase')

    const { data, error } = await supabaseAdmin
      .from('inspection_requests')
      .select(`
        id,
        request_number,
        status,
        created_at,
        scheduled_date,
        notes,
        initiated_by,
        location_id,
        ho_storekeeper_id,
        ho_storekeeper_present,
        ho_storekeeper_confirmed_at,
        inspection_batches (
          id,
          batch_number,
          expected_quantity,
          chemical_id,
          location_id,
          is_locked,
          chemicals (
            name,
            measurement_unit
          )
        ),
        inspection_confirmations (
          id,
          department,
          confirmed_at,
          confirmed_by,
          rejected_at,
          rejected_by,
          remarks
        )
      `)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) {
      console.error('[v0] Supabase query error:', error)
      throw error
    }

    console.log('[v0] Completed inspections fetched:', data?.length || 0, 'records')

    // Fetch preparation rates for each inspection
    const enrichedWithRates = await Promise.all(
      (data || []).map(async (insp: any) => {
        try {
          const { data: rates } = await supabaseAdmin
            .from('preparation_rates')
            .select('*')
            .eq('inspection_id', insp.id)
            .order('created_at', { ascending: false })

          return {
            ...insp,
            preparation_rates: rates || [],
            confirmed_departments: (insp.inspection_confirmations || [])
              .filter((c: any) => c.confirmed_at && !c.rejected_at)
              .map((c: any) => c.department),
            pending_departments: ['Audit', 'Procurement', 'Security', 'User Department'].filter(
              dept => !(insp.inspection_confirmations || []).some((c: any) => c.department === dept && (c.confirmed_at || c.rejected_at))
            ),
            rejected_departments: (insp.inspection_confirmations || [])
              .filter((c: any) => c.rejected_at && !c.confirmed_at)
              .map((c: any) => c.department),
          }
        } catch (err) {
          console.error('[v0] Error fetching rates for inspection', insp.id, err)
          return {
            ...insp,
            preparation_rates: [],
            confirmed_departments: (insp.inspection_confirmations || [])
              .filter((c: any) => c.confirmed_at && !c.rejected_at)
              .map((c: any) => c.department),
            pending_departments: ['Audit', 'Procurement', 'Security', 'User Department'].filter(
              dept => !(insp.inspection_confirmations || []).some((c: any) => c.department === dept && (c.confirmed_at || c.rejected_at))
            ),
            rejected_departments: (insp.inspection_confirmations || [])
              .filter((c: any) => c.rejected_at && !c.confirmed_at)
              .map((c: any) => c.department),
          }
        }
      })
    )

    console.log('[v0] /api/inspections/completed returning', enrichedWithRates.length, 'completed inspections with preparation rates')
    return NextResponse.json(enrichedWithRates)
  } catch (error: any) {
    console.error('[v0] /api/inspections/completed Error:', error.message || error)
    return NextResponse.json({ error: error.message || 'API error' }, { status: 500 })
  }
}
