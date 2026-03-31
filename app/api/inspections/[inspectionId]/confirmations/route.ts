import { NextResponse, NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET(req: NextRequest, { params }: { params: Promise<{ inspectionId: string }> }) {
  try {
    const { inspectionId } = await params

    if (!inspectionId) {
      return NextResponse.json({ error: 'Inspection ID is required' }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data, error } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('id, department, confirmed_by, confirmed_at, remarks')
      .eq('inspection_id', inspectionId)
      .order('confirmed_at', { ascending: true })

    if (error) throw error

    return NextResponse.json(data || [])
  } catch (error: any) {
    console.error('[inspections/confirmations] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
