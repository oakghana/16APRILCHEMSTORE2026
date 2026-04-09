import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  try {
    // Use service-role key to bypass RLS
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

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

    const inspectionIds = (data || []).map((insp: any) => insp.id).filter(Boolean)
    const ratesByInspectionId = new Map<string, any[]>()

    if (inspectionIds.length > 0) {
      const { data: rates, error: ratesError } = await supabaseAdmin
        .from('preparation_rates')
        .select('*')
        .in('inspection_id', inspectionIds)
        .order('created_at', { ascending: false })

      if (ratesError) {
        console.error('[v0] Failed to fetch preparation rates in batch:', ratesError)
      } else {
        for (const rate of rates || []) {
          const key = String(rate.inspection_id)
          const arr = ratesByInspectionId.get(key)
          if (arr) {
            arr.push(rate)
          } else {
            ratesByInspectionId.set(key, [rate])
          }
        }
      }
    }

    const enrichedWithRates = (data || []).map((insp: any) => ({
      ...insp,
      preparation_rates: ratesByInspectionId.get(String(insp.id)) || [],
      confirmed_departments: (insp.inspection_confirmations || [])
        .filter((c: any) => c.confirmed_at && !c.rejected_at)
        .map((c: any) => c.department),
      pending_departments: ['Audit', 'Procurement', 'Security', 'User Department'].filter(
        dept => !(insp.inspection_confirmations || []).some((c: any) => c.department === dept && (c.confirmed_at || c.rejected_at))
      ),
      rejected_departments: (insp.inspection_confirmations || [])
        .filter((c: any) => c.rejected_at && !c.confirmed_at)
        .map((c: any) => c.department),
    }))

    return NextResponse.json(enrichedWithRates)
  } catch (error: any) {
    console.error('[v0] /api/inspections/completed Error:', error.message || error)
    return NextResponse.json({ error: error.message || 'API error' }, { status: 500 })
  }
}
