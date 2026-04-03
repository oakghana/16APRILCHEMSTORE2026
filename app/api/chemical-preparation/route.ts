'use server'

import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const data = await request.json()

    const {
      chemical_id,
      receipt_id,
      batch_number,
      preparation_instructions,
      safety_precautions,
      storage_conditions,
      usage_dilution_ratio,
      application_method,
      evidence_image_url,
      notes,
    } = data

    // Validate required fields
    if (!chemical_id || !batch_number) {
      return NextResponse.json(
        { error: 'Missing required fields: chemical_id, batch_number' },
        { status: 400 }
      )
    }

    // Save preparation info
    const { data: prepInfo, error: prepError } = await supabase
      .from('chemical_preparation_info')
      .insert([
        {
          chemical_id,
          receipt_id,
          batch_number,
          preparation_instructions,
          safety_precautions,
          storage_conditions,
          usage_dilution_ratio,
          application_method,
          evidence_image_url,
          notes,
          created_at: new Date().toISOString(),
        },
      ])
      .select()
      .single()

    if (prepError) {
      console.error('[v0] Error saving preparation info:', prepError)
      return NextResponse.json(
        { error: 'Failed to save preparation info', details: prepError.message },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { success: true, data: prepInfo },
      { status: 201 }
    )
  } catch (error) {
    console.error('[v0] Error in POST /api/chemical-preparation:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: String(error) },
      { status: 500 }
    )
  }
}

// GET preparation info for a specific chemical and batch
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const searchParams = request.nextUrl.searchParams
    const chemical_id = searchParams.get('chemical_id')
    const batch_number = searchParams.get('batch_number')

    if (!chemical_id || !batch_number) {
      return NextResponse.json(
        { error: 'Missing required query parameters: chemical_id, batch_number' },
        { status: 400 }
      )
    }

    const { data: prepInfo, error: prepError } = await supabase
      .from('chemical_preparation_info')
      .select('*')
      .eq('chemical_id', chemical_id)
      .eq('batch_number', batch_number)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (prepError) {
      console.error('[v0] Error fetching preparation info:', prepError)
      return NextResponse.json(
        { error: 'Failed to fetch preparation info', details: prepError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: prepInfo }, { status: 200 })
  } catch (error) {
    console.error('[v0] Error in GET /api/chemical-preparation:', error)
    return NextResponse.json(
      { error: 'Internal server error', details: String(error) },
      { status: 500 }
    )
  }
}
