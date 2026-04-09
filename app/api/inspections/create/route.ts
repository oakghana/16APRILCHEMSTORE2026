import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const body = await req.json()
    const { userId, locationId, notes, selectedStockIds } = body

    if (!userId || !locationId || !selectedStockIds?.length) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Generate inspection number
    const { count } = await supabaseAdmin
      .from('inspection_requests')
      .select('id', { count: 'exact', head: true })

    const requestNumber = `INS-${new Date().toISOString().split('T')[0]}-${String((count || 0) + 1).padStart(4, '0')}`

    // Create inspection request
    const { data: inspectionRequest, error: reqError } = await supabaseAdmin
      .from('inspection_requests')
      .insert({
        request_number: requestNumber,
        location_id: locationId,
        initiated_by: userId,
        scheduled_date: new Date().toISOString().split('T')[0],
        status: 'pending',
        notes: notes || null,
        ho_storekeeper_id: userId,
        ho_storekeeper_present: false,
      })
      .select()
      .single()

    if (reqError) throw reqError

    // Fetch all selected stock rows in one query and insert inspection batches in bulk.
    const { data: stockEntries, error: stockError } = await supabaseAdmin
      .from('chemical_stock')
      .select('id, chemical_id, location_id, current_stock')
      .in('id', selectedStockIds)

    if (stockError) throw stockError

    const nowIso = new Date().toISOString()
    const batchRows = (stockEntries || []).map((stockEntry: any) => ({
      inspection_id: inspectionRequest.id,
      chemical_id: stockEntry.chemical_id,
      location_id: stockEntry.location_id,
      expected_quantity: stockEntry.current_stock,
      is_locked: true,
      locked_at: nowIso,
      batch_number: `BATCH-${inspectionRequest.id}-${stockEntry.id}`,
    }))

    if (batchRows.length > 0) {
      const { error: batchInsertError } = await supabaseAdmin
        .from('inspection_batches')
        .insert(batchRows)

      if (batchInsertError) throw batchInsertError
    }

    // Notify all relevant roles about the new batch inspection request
    // authorization_notifications uses integer user_id matching qcc_users.id
    const notifyRoleNames = [
      'Head Office Executive',
      'Head Office Account Head',
      'Audit',
      'Procurement',
      'Security',
      'User Department',
    ]

    const { data: roles, error: rolesError } = await supabaseAdmin
      .from('user_roles')
      .select('id, name')
      .in('name', notifyRoleNames)

    if (rolesError) throw rolesError

    const roleIds = (roles || []).map((r: any) => r.id)
    if (roleIds.length > 0) {
      const { data: roleUsers, error: roleUsersError } = await supabaseAdmin
        .from('qcc_users')
        .select('id')
        .in('role_id', roleIds)
        .eq('status', 'active')

      if (roleUsersError) throw roleUsersError

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      const notificationRows = (roleUsers || [])
        .filter((u: any) => u.id !== userId)
        .map((u: any) => ({
          user_id: u.id,
          type: 'inspection_pending',
          title: 'Batch Inspection Request Pending Your Action',
          description: `Inspection ${requestNumber} has been created and requires your department's participation. Please open the Batch Inspection tab on your dashboard to review and confirm.`,
          action_url: '/dashboard?tab=batch-inspection',
          read: false,
          expires_at: expiresAt,
        }))

      if (notificationRows.length > 0) {
        const { error: notificationsError } = await supabaseAdmin
          .from('authorization_notifications')
          .insert(notificationRows)

        if (notificationsError) throw notificationsError
      }
    }

    return NextResponse.json({
      success: true,
      request_number: requestNumber,
      inspection_id: inspectionRequest.id,
    })
  } catch (error: any) {
    console.error('[inspections/create] Error:', error)
    return NextResponse.json({ error: error.message || 'Failed to create inspection' }, { status: 500 })
  }
}
