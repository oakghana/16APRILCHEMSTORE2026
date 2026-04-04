import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  try {
    // Use service-role key to bypass RLS — all HO roles must see all inspection requests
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
        )
      `)
      .neq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) throw error

    // Return filtered list without enrichment for better performance
    return NextResponse.json(data || [])
  } catch (error: any) {
    console.error('[inspections/list] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
