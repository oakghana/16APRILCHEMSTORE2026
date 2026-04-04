import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Fetch all completed batch inspections with full details
    const { data: completedInspections, error: inspError } = await supabaseAdmin
      .from('chemical_batch_inspections')
      .select(`
        *,
        chemicals(name, measurement_unit),
        chemical_receipts(
          id,
          batch_number,
          receipt_date,
          expiry_date,
          number_of_units,
          unit_price,
          suppliers(name)
        )
      `)
      .eq('inspection_status', 'Completed')
      .order('inspected_at', { ascending: false })

    if (inspError) throw inspError

    // Enrich with preparation details
    const enrichedData = await Promise.all((completedInspections || []).map(async (inspection: any) => {
      // Fetch preparation rates for this batch
      const { data: prepRates } = await supabaseAdmin
        .from('preparation_rates_executive_report')
        .select('*')
        .eq('batch_number', inspection.batch_number)
        .limit(1)
        .maybeSingle()

      // Fetch inspection entry details (staff preparation details)
      const { data: inspectionEntries } = await supabaseAdmin
        .from('inspection_entries')
        .select('*')
        .eq('batch_id', inspection.id)

      return {
        id: inspection.id,
        batch_number: inspection.batch_number,
        chemical_name: inspection.chemicals?.name || `Chemical #${inspection.chemical_id}`,
        measurement_unit: inspection.chemicals?.measurement_unit,
        quantity_expected: inspection.quantity_expected,
        supplier_name: inspection.chemical_receipts?.[0]?.suppliers?.name || 'Unknown',
        receipt_date: inspection.chemical_receipts?.[0]?.receipt_date,
        expiry_date: inspection.chemical_receipts?.[0]?.expiry_date,
        number_of_units: inspection.chemical_receipts?.[0]?.number_of_units,
        unit_price: inspection.chemical_receipts?.[0]?.unit_price,
        inspected_at: inspection.inspected_at,
        inspected_by: inspection.inspected_by,
        quality_rating: inspection.quality_rating,
        remarks: inspection.remarks,
        inspection_status: inspection.inspection_status,
        created_at: inspection.created_at,
        updated_at: inspection.updated_at,
        preparation_details: prepRates ? {
          preparation_rate: prepRates.preparation_rate,
          rate_unit: prepRates.rate_unit,
          dilution_ratio: prepRates.dilution_ratio,
          concentration_percentage: prepRates.concentration_percentage,
          application_method: prepRates.application_method,
          recommended_volume_per_hectare: prepRates.recommended_volume_per_hectare,
          research_notes: prepRates.research_notes,
          storekeeper_confirmation: prepRates.storekeeper_confirmation,
          confirmed_at: prepRates.confirmed_at,
        } : null,
        inspection_entries: inspectionEntries || [],
      }
    }))

    return NextResponse.json(enrichedData)
  } catch (error: any) {
    console.error('[completed-inspections] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
