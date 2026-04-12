import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminRole, isCentralKeeperRole, isHeadOfficeExecutiveRole } from '@/lib/role-utils'

/**
 * Batch process all pending allocations and deduct their stocks
 * This can be called periodically or manually by administrators
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const adminUserId = Number(body?.adminUserId)

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    if (!adminUserId) {
      return NextResponse.json({ error: 'adminUserId is required' }, { status: 400 })
    }

    const { data: actor, error: actorError } = await supabase
      .from('qcc_users')
      .select('id, status, is_deactivated, user_roles(name)')
      .eq('id', adminUserId)
      .maybeSingle()

    if (actorError || !actor) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const actorInactive = actor.is_deactivated === true || actor.status === 'inactive' || actor.status === 'deactivated'
    if (actorInactive) {
      return NextResponse.json({ error: 'Account is deactivated' }, { status: 403 })
    }

    const actorRoleName = String((actor.user_roles as any)?.name || '')
    const canProcess = isAdminRole(actorRoleName) || isCentralKeeperRole(actorRoleName) || isHeadOfficeExecutiveRole(actorRoleName)
    if (!canProcess) {
      return NextResponse.json({ error: 'Not authorized to process pending allocations' }, { status: 403 })
    }

    console.log('[v0] Processing pending allocation stock deductions')

    // Get all allocations that are confirmed but stock hasn't been deducted yet
    const { data: pendingAllocations, error: fetchError } = await supabase
      .from('chemical_allocations')
      .select('id, chemical_id, from_location_id, to_location_id, quantity_allocated, status')
      .or(`status.eq.confirmed,status.eq.approved`)
      .neq('status', 'stock_deducted')
      .neq('status', 'rejected')

    if (fetchError) {
      console.error('[v0] Error fetching pending allocations:', fetchError)
      return NextResponse.json({ error: fetchError.message }, { status: 500 })
    }

    console.log('[v0] Found pending allocations:', pendingAllocations?.length || 0)

    const results = []

    for (const allocation of pendingAllocations || []) {
      try {
        console.log('[v0] Processing allocation:', allocation.id)

        // Call the allocation confirmation webhook
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/allocations/confirm`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              allocation_id: allocation.id,
              processedByUserId: adminUserId,
            }),
          }
        )

        const data = await response.json()
        results.push({
          allocation_id: allocation.id,
          success: response.ok,
          message: data.message || data.error,
        })

        console.log('[v0] Allocation processed:', { allocation_id: allocation.id, success: response.ok })
      } catch (err: any) {
        console.error('[v0] Error processing allocation:', allocation.id, err)
        results.push({
          allocation_id: allocation.id,
          success: false,
          message: err.message,
        })
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: `Processed ${results.length} allocations`,
        processed: results.length,
        results,
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[v0] Batch processing error:', error)
    return NextResponse.json(
      { error: error.message || 'Batch processing failed' },
      { status: 500 }
    )
  }
}
