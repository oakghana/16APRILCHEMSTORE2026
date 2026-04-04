import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ inspectionId: string }> }
) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { inspectionId } = await params

    if (!inspectionId) {
      return NextResponse.json({ error: 'Missing inspection ID' }, { status: 400 })
    }

    // Fetch inspection with related data
    const { data: inspection, error: inspErr } = await supabaseAdmin
      .from('inspection_requests')
      .select(`
        id,
        request_number,
        status,
        created_at,
        updated_at,
        scheduled_date,
        scheduled_time,
        notes,
        initiated_by,
        location_id,
        ho_storekeeper_id,
        ho_storekeeper_present,
        ho_storekeeper_confirmed_at
      `)
      .eq('id', inspectionId)
      .maybeSingle()

    if (inspErr) {
      console.error('[inspection/detail] DB error:', inspErr)
      return NextResponse.json({ error: inspErr.message }, { status: 500 })
    }

    if (!inspection) {
      return NextResponse.json({ error: 'Inspection not found' }, { status: 404 })
    }

    // Resolve location name
    let locationName = 'N/A'
    if (inspection.location_id) {
      const { data: loc } = await supabaseAdmin
        .from('qcc_locations')
        .select('name')
        .eq('id', inspection.location_id)
        .maybeSingle()
      if (loc?.name) locationName = loc.name
    }

    // Resolve initiated_by user name
    let initiatedByName = 'N/A'
    if (inspection.initiated_by) {
      const { data: initiator } = await supabaseAdmin
        .from('qcc_users')
        .select('full_name')
        .eq('id', inspection.initiated_by)
        .maybeSingle()
      if (initiator?.full_name) initiatedByName = initiator.full_name
    }

    // Fetch confirmations
    const { data: confirmations } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('id, department, confirmed_at, confirmed_by, remarks')
      .eq('inspection_id', inspectionId)

    // Resolve confirmer names
    const enrichedConfirmations = await Promise.all(
      (confirmations || []).map(async (c: any) => {
        let inspectorName = 'N/A'
        if (c.confirmed_by) {
          const { data: confirmer } = await supabaseAdmin
            .from('qcc_users')
            .select('full_name')
            .eq('id', c.confirmed_by)
            .maybeSingle()
          if (confirmer?.full_name) inspectorName = confirmer.full_name
        }
        return { ...c, inspector_name: inspectorName }
      })
    )

    // Fetch inspection batches with chemical names and inspection entries
    const { data: batches } = await supabaseAdmin
      .from('inspection_batches')
      .select(`
        id,
        batch_number,
        expected_quantity,
        is_locked,
        locked_at,
        chemical_id,
        chemicals!inspection_batches_chemical_id_fkey(name, measurement_unit),
        inspection_entries(
          id,
          quantity_inspected,
          submitted_at,
          submitted_by
        )
      `)
      .eq('inspection_id', inspectionId)

    return NextResponse.json({
      ...inspection,
      location_name: locationName,
      initiated_by_name: initiatedByName,
      inspection_confirmations: enrichedConfirmations,
      inspection_batches: batches || [],
    })
  } catch (err: any) {
    console.error('[inspection/detail] Error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
