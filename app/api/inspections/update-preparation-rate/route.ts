import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function PUT(request: Request) {
  try {
    const { rateId, inspectionId, batchId, ...updateData } = await request.json()

    if (!rateId || !inspectionId || !batchId) {
      return NextResponse.json(
        { error: 'Missing required fields: rateId, inspectionId, batchId' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Check if batch is locked or issued - prevent editing if so
    const { data: batchData, error: batchError } = await supabaseAdmin
      .from('inspection_batches')
      .select('is_locked, issued_at')
      .eq('id', batchId)
      .single()

    if (batchError) throw batchError

    if (batchData?.issued_at) {
      return NextResponse.json(
        { error: 'Cannot edit preparation rate: batch has been issued to staff' },
        { status: 403 }
      )
    }

    if (batchData?.is_locked) {
      return NextResponse.json(
        { error: 'Cannot edit preparation rate: batch is locked' },
        { status: 403 }
      )
    }

    // Update the preparation rate
    const { data, error } = await supabaseAdmin
      .from('preparation_rates')
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq('id', rateId)
      .eq('inspection_id', inspectionId)
      .select()
      .single()

    if (error) throw error

    console.log('[v0] Preparation rate updated:', rateId)
    return NextResponse.json({ data })
  } catch (error: any) {
    console.error('[v0] Error updating preparation rate:', error.message)
    return NextResponse.json({ error: error.message || 'Failed to update rate' }, { status: 500 })
  }
}
