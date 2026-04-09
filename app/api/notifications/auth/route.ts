import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId')
    if (!userId) return NextResponse.json({ notifications: [] })

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data, error } = await supabaseAdmin
      .from('authorization_notifications')
      .select('*')
      .eq('user_id', parseInt(userId))
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) throw error

    const notifications = (data || []).map((row: any) => ({
      ...row,
      is_read: Boolean(row?.is_read ?? row?.read ?? false),
      read: Boolean(row?.read ?? row?.is_read ?? false),
    }))

    return NextResponse.json({ notifications })
  } catch (error: any) {
    console.error('[notifications/auth] GET error:', error)
    return NextResponse.json({ notifications: [] })
  }
}
