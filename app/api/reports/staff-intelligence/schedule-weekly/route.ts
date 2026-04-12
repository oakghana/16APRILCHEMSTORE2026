import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

function getBaseUrl(req: NextRequest) {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    `${req.nextUrl.protocol}//${req.nextUrl.host}`
  )
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization')
    const expectedToken = process.env.REPORT_SNAPSHOT_CRON_TOKEN

    if (expectedToken && authHeader !== `Bearer ${expectedToken}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: roleRows } = await supabase
      .from('user_roles')
      .select('id, name')

    const roleIdSet = new Set<number>()
    for (const role of roleRows || []) {
      const name = String((role as any).name || '').toLowerCase()
      if (name.includes('regional manager') || name.includes('head office hod') || name.includes('head office head of department')) {
        roleIdSet.add(Number((role as any).id || 0))
      }
    }

    if (roleIdSet.size === 0) {
      return NextResponse.json({ success: true, processed: 0, message: 'No RM/HOD roles found' })
    }

    const { data: users } = await supabase
      .from('qcc_users')
      .select('id, role_id, status, is_deactivated')
      .in('role_id', Array.from(roleIdSet))
      .eq('is_deactivated', false)

    const eligibleUsers = (users || []).filter((u: any) => u.status !== 'inactive' && u.status !== 'deactivated')

    const baseUrl = getBaseUrl(req)
    let processed = 0
    const errors: Array<{ userId: number; error: string }> = []

    for (const user of eligibleUsers) {
      const userId = Number((user as any).id || 0)
      if (!userId) continue

      try {
        const res = await fetch(`${baseUrl}/api/reports/staff-intelligence?userId=${userId}&period=weekly`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
        })

        if (!res.ok) {
          const text = await res.text()
          errors.push({ userId, error: text.slice(0, 180) || `HTTP ${res.status}` })
        } else {
          processed += 1
        }
      } catch (error: any) {
        errors.push({ userId, error: error?.message || 'Unknown error' })
      }
    }

    return NextResponse.json({
      success: true,
      processed,
      attempted: eligibleUsers.length,
      errors,
      message: 'Weekly snapshot generation completed',
    })
  } catch (error: any) {
    console.error('[reports/staff-intelligence/schedule-weekly] error:', error)
    return NextResponse.json({ error: error?.message || 'Failed to schedule weekly snapshots' }, { status: 500 })
  }
}
