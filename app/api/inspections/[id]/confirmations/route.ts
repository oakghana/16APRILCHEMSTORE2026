import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: inspectionId } = await params
    
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Get all confirmations for this inspection
    const { data, error } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('*')
      .eq('inspection_id', inspectionId)

    if (error) throw error

    return NextResponse.json(data || [])
  } catch (error: any) {
    console.error('[inspections/:id/confirmations] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
