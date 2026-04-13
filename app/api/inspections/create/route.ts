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
    const { userId, locationId, notes, selectedReceiptIds, selectedStockIds } = body
    const receiptIds = Array.isArray(selectedReceiptIds)
      ? selectedReceiptIds
      : Array.isArray(selectedStockIds)
        ? selectedStockIds
        : []

    if (!userId || !locationId || receiptIds.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Fetch selected receipt rows FIRST so we have batch numbers ready for both
    // duplicate-check and embedding into the inspection_request row.
    const { data: receiptEntries, error: receiptError } = await supabaseAdmin
      .from('chemical_receipts')
      .select('id, chemical_id, location_id, number_of_units, batch_number')
      .in('id', receiptIds)

    if (receiptError) throw receiptError

    if (!receiptEntries || receiptEntries.length === 0) {
      return NextResponse.json({ error: 'No eligible receipt batches found' }, { status: 400 })
    }

    const selectedBatchNumbers = receiptEntries
      .map((r: any) => String(r.batch_number || '').trim())
      .filter(Boolean)

    // Generate inspection number
    const { count } = await supabaseAdmin
      .from('inspection_requests')
      .select('id', { count: 'exact', head: true })

    const requestNumber = `INS-${new Date().toISOString().split('T')[0]}-${String((count || 0) + 1).padStart(4, '0')}`

    // Base payload for inspection_request
    const basePayload: Record<string, any> = {
      request_number: requestNumber,
      location_id: locationId,
      initiated_by: userId,
      scheduled_date: new Date().toISOString().split('T')[0],
      status: 'pending',
      notes: notes || null,
      ho_storekeeper_id: userId,
      ho_storekeeper_present: false,
    }

    // Include receipt_batch_numbers so the receipt list UI can find inspection
    // status without traversing inspection_batches (which may be RLS-restricted).
    // Gracefully omitted if the column does not yet exist.
    const payloadWithBatches = selectedBatchNumbers.length > 0
      ? { ...basePayload, receipt_batch_numbers: selectedBatchNumbers }
      : basePayload

    let { data: inspectionRequest, error: reqError } = await supabaseAdmin
      .from('inspection_requests')
      .insert(payloadWithBatches)
      .select()
      .single()

    if (reqError) {
      if ((reqError as any).code === '42703') {
        // Column not yet added — fall back to insert without receipt_batch_numbers.
        const fallback = await supabaseAdmin
          .from('inspection_requests')
          .insert(basePayload)
          .select()
          .single()
        if (fallback.error) throw fallback.error
        inspectionRequest = fallback.data
      } else {
        throw reqError
      }
    }

    // Prevent duplicate population: batches already in pending/scheduled/completed inspections are not allowed.
    if (selectedBatchNumbers.length > 0) {
      const { data: existingBatchRows } = await supabaseAdmin
        .from('inspection_batches')
        .select('batch_number, inspection_id')
        .in('batch_number', selectedBatchNumbers)

      const inspectionIds = Array.from(new Set((existingBatchRows || []).map((b: any) => b.inspection_id).filter(Boolean)))
      if (inspectionIds.length > 0) {
        const { data: existingRequests } = await supabaseAdmin
          .from('inspection_requests')
          .select('id, status')
          .in('id', inspectionIds)
          .in('status', ['pending', 'scheduled', 'completed'])

        const activeInspectionIdSet = new Set((existingRequests || []).map((r: any) => r.id))
        const conflictedBatch = (existingBatchRows || []).find((row: any) => activeInspectionIdSet.has(row.inspection_id))
        if (conflictedBatch?.batch_number) {
          return NextResponse.json(
            { error: `Batch ${conflictedBatch.batch_number} is already in inspection workflow` },
            { status: 409 }
          )
        }
      }
    }

    const nowIso = new Date().toISOString()
    const batchRows = (receiptEntries || []).map((receiptEntry: any) => ({
      inspection_id: inspectionRequest.id,
      chemical_id: receiptEntry.chemical_id,
      location_id: receiptEntry.location_id,
      expected_quantity: Number(receiptEntry.number_of_units || 0),
      is_locked: true,
      locked_at: nowIso,
      batch_number: receiptEntry.batch_number || `RECEIPT-${receiptEntry.id}`,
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
