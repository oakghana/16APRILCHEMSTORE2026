import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: Request) {
  try {
    const { inspectionId, batchIds, issuedByUserId } = await request.json()

    if (!inspectionId || !batchIds || batchIds.length === 0) {
      return NextResponse.json(
        { error: 'Missing required fields: inspectionId, batchIds' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const timestamp = new Date().toISOString()

    // Check if all departments have confirmed
    const { data: confirmations, error: confirmError } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('department, confirmed_at')
      .eq('inspection_id', inspectionId)

    if (confirmError) throw confirmError

    const confirmedDepts = (confirmations || [])
      .filter((c: any) => c.confirmed_at)
      .map((c: any) => c.department)

    const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
    const allConfirmed = requiredDepts.every(dept => confirmedDepts.includes(dept))

    if (!allConfirmed) {
      return NextResponse.json(
        { 
          error: 'Cannot issue batch: Not all departments have confirmed. Pending: ' +
                 requiredDepts.filter(d => !confirmedDepts.includes(d)).join(', ')
        },
        { status: 403 }
      )
    }

    // Lock the batches and set issued_at
    const { error: lockError } = await supabaseAdmin
      .from('inspection_batches')
      .update({
        is_locked: true,
        locked_at: timestamp,
        issued_at: timestamp,
      })
      .in('id', batchIds)
      .eq('inspection_id', inspectionId)

    if (lockError) throw lockError

    // Update inspection request status to completed
    const { error: statusError } = await supabaseAdmin
      .from('inspection_requests')
      .update({
        status: 'completed',
        updated_at: timestamp,
      })
      .eq('id', inspectionId)

    if (statusError) throw statusError

    console.log('[v0] Batch inspection issued:', inspectionId, 'batches:', batchIds.length)
    return NextResponse.json({
      success: true,
      message: 'Batch inspection issued successfully',
      issued_at: timestamp,
    })
  } catch (error: any) {
    console.error('[v0] Error issuing batch inspection:', error.message)
    return NextResponse.json({ error: error.message || 'Failed to issue batch' }, { status: 500 })
  }
}
