import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(request: NextRequest) {
  try {
    const supabase = getSupabaseAdmin()
    const body = await request.json()

    const {
      inspection_id,
      chemical_id,
      preparation_rate,
      rate_unit,
      dilution_ratio,
      concentration_percentage,
      application_method,
      research_notes,
      status,
      batch_number,
    } = body

    // Validate required fields
    if (!inspection_id || !chemical_id || !preparation_rate) {
      return NextResponse.json(
        { error: 'Missing required fields: inspection_id, chemical_id, preparation_rate' },
        { status: 400 }
      )
    }

    // Fetch latest existing rate (if any). Use list + limit to avoid maybeSingle errors
    // when historical duplicates exist.
    const { data: existingRates, error: existingError } = await supabase
      .from('preparation_rates')
      .select('id')
      .eq('inspection_id', inspection_id)
      .eq('chemical_id', chemical_id)
      .order('id', { ascending: false })
      .limit(1)

    if (existingError) throw existingError

    const existingRateId = existingRates?.[0]?.id

    let result

    if (existingRateId) {
      // Update existing rate
      const { data, error } = await supabase
        .from('preparation_rates')
        .update({
          preparation_rate: parseFloat(preparation_rate),
          rate_unit: rate_unit || 'ml/L',
          dilution_ratio: dilution_ratio || null,
          concentration_percentage: concentration_percentage ? parseFloat(concentration_percentage) : null,
          application_method: application_method || null,
          research_notes: research_notes || null,
          status: status || 'pending',
           batch_number: batch_number || null,
           updated_at: new Date().toISOString(),
         })
         .eq('id', existingRateId)
        .select()
        .single()

      if (error) throw error
      result = data
    } else {
      // Create new rate
      const { data, error } = await supabase
        .from('preparation_rates')
        .insert({
          inspection_id,
          batch_number: batch_number || null,
          chemical_id,
          preparation_rate: parseFloat(preparation_rate),
          rate_unit: rate_unit || 'ml/L',
          dilution_ratio: dilution_ratio || null,
          concentration_percentage: concentration_percentage ? parseFloat(concentration_percentage) : null,
          application_method: application_method || null,
          research_notes: research_notes || null,
          status: status || 'pending',
          created_at: new Date().toISOString(),
        })
        .select()
        .single()

      if (error) throw error
      result = data
    }

    return NextResponse.json(
      {
        success: true,
        data: result,
        message: existingRateId ? 'Preparation rate updated successfully' : 'Preparation rate recorded successfully',
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[Preparation Rates API] Error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to save preparation rate' },
      { status: 500 }
    )
  }
}
