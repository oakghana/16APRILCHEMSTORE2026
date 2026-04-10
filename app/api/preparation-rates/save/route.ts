import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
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
      recorded_by,
    } = body

    // Validate required fields
    if (!inspection_id || !chemical_id || !preparation_rate) {
      return NextResponse.json(
        { error: 'Missing required fields: inspection_id, chemical_id, preparation_rate' },
        { status: 400 }
      )
    }

    // Check if a preparation rate already exists for this inspection/chemical combination
    const { data: existingRate } = await supabase
      .from('preparation_rates')
      .select('id')
      .eq('inspection_id', inspection_id)
      .eq('chemical_id', chemical_id)
      .maybeSingle()

    let result

    if (existingRate) {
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
          recorded_by: recorded_by || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingRate.id)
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
          chemical_id,
          preparation_rate: parseFloat(preparation_rate),
          rate_unit: rate_unit || 'ml/L',
          dilution_ratio: dilution_ratio || null,
          concentration_percentage: concentration_percentage ? parseFloat(concentration_percentage) : null,
          application_method: application_method || null,
          research_notes: research_notes || null,
          status: status || 'pending',
          recorded_by: recorded_by || null,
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
        message: existingRate ? 'Preparation rate updated successfully' : 'Preparation rate recorded successfully',
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[Preparation Rates API] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to save preparation rate' },
      { status: 500 }
    )
  }
}
