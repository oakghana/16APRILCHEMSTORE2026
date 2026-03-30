import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  try {
    const { ids } = await request.json()
    if (!ids?.length) return NextResponse.json({ ok: true })

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { error } = await supabaseAdmin
      .from('authorization_notifications')
      .update({ read: true })
      .in('id', ids)

    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (error: any) {
    console.error('[notifications/auth/mark-read] POST error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
