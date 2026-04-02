import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')

    if (action === 'records') {
      const { data, error } = await supabase
        .from('preparation_rates')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      return NextResponse.json({ data })
    }

    if (action === 'stats') {
      const { data, error } = await supabase
        .from('preparation_rates')
        .select('chemical_id, preparation_rate, created_at, status, storekeeper_confirmation')

      if (error) throw error
      
      // Calculate statistics
      const grouped: Record<number, any[]> = {}
      data?.forEach((record) => {
        if (!grouped[record.chemical_id]) {
          grouped[record.chemical_id] = []
        }
        grouped[record.chemical_id].push(record)
      })

      const stats = Object.entries(grouped).map(([chemId, records]) => {
        const rates = records.map((r) => r.preparation_rate)
        return {
          chemical_id: parseInt(chemId),
          total_records: records.length,
          average_rate: (rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(4),
          min_rate: Math.min(...rates),
          max_rate: Math.max(...rates),
          confirmed: records.filter((r) => r.storekeeper_confirmation).length,
        }
      })

      return NextResponse.json({ stats })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('[v0] Error in research API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const body = await request.json()

    if (body.action === 'create') {
      const { error } = await supabase
        .from('preparation_rates')
        .insert({
          batch_number: body.batch_number,
          chemical_id: body.chemical_id,
          chemical_name: body.chemical_name,
          preparation_rate: parseFloat(body.preparation_rate),
          rate_unit: body.rate_unit,
          concentration_percentage: body.concentration_percentage ? parseFloat(body.concentration_percentage) : null,
          dilution_ratio: body.dilution_ratio || null,
          recommended_volume_per_hectare: body.recommended_volume_per_hectare ? parseFloat(body.recommended_volume_per_hectare) : null,
          application_method: body.application_method || null,
          research_notes: body.research_notes || null,
          remarks: body.remarks || null,
          consultation_date: new Date().toISOString(),
          status: 'pending',
          provided_by_user_id: body.user_id,
          storekeeper_confirmation: false,
        })

      if (error) throw error
      return NextResponse.json({ success: true })
    }

    if (body.action === 'update') {
      const { error } = await supabase
        .from('preparation_rates')
        .update({
          batch_number: body.batch_number,
          chemical_name: body.chemical_name,
          preparation_rate: parseFloat(body.preparation_rate),
          rate_unit: body.rate_unit,
          concentration_percentage: body.concentration_percentage ? parseFloat(body.concentration_percentage) : null,
          dilution_ratio: body.dilution_ratio || null,
          recommended_volume_per_hectare: body.recommended_volume_per_hectare ? parseFloat(body.recommended_volume_per_hectare) : null,
          application_method: body.application_method || null,
          research_notes: body.research_notes || null,
          remarks: body.remarks || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', body.id)

      if (error) throw error
      return NextResponse.json({ success: true })
    }

    if (body.action === 'delete') {
      const { error } = await supabase
        .from('preparation_rates')
        .delete()
        .eq('id', body.id)

      if (error) throw error
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('[v0] Error in research API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
