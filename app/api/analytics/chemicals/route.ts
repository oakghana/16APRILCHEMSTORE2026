import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createClient()

    // Get current authenticated user
    const { data: { user: authUser } } = await supabase.auth.getUser()

    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Fetch all active chemicals
    const { data: chemicals, error } = await supabase
      .from('chemicals')
      .select('id, name, measurement_unit')
      .eq('is_active', true)
      .order('name')

    if (error) {
      console.error('[v0] Error fetching chemicals:', error)
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: chemicals || [],
    })
  } catch (error) {
    console.error('[v0] Chemicals API error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
