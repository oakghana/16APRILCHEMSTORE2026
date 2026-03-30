import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Service-role client bypasses RLS
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: NextRequest) {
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

    // Create inspection_batches entries for each selected chemical_stock row
    for (const stockId of selectedStockIds) {
      // Get the stock entry details
      const { data: stockEntry } = await supabaseAdmin
        .from('chemical_stock')
        .select('chemical_id, location_id, current_stock')
        .eq('id', stockId)
        .single()

      if (stockEntry) {
        await supabaseAdmin.from('inspection_batches').insert({
          inspection_id: inspectionRequest.id,
          chemical_id: stockEntry.chemical_id,
          location_id: stockEntry.location_id,
          expected_quantity: stockEntry.current_stock,
          is_locked: true,
          locked_at: new Date().toISOString(),
          batch_number: `BATCH-${inspectionRequest.id}-${stockId}`,
        })
      }
    }

    // Per spec: notify HO Executive (first approver) and HO Accounts Head (second approver)
    // Also notify the entire inspection team (all HO Store Keeper / HO Accounts Head users)
    const notifyRoles = [
      'Head Office Executive',        // first approver
      'Head Office Account Head',     // second approver
      'Head Office Central Stores Keeper', // initiator role — also notified
    ]

    for (const roleName of notifyRoles) {
      const { data: role } = await supabaseAdmin
        .from('user_roles')
        .select('id')
        .ilike('name', `%${roleName.replace('Head Office ', '')}%`)
        .maybeSingle()

      if (role) {
        const { data: roleUsers } = await supabaseAdmin
          .from('qcc_users')
          .select('id')
          .eq('role_id', role.id)
          .eq('active', true)

        for (const u of roleUsers || []) {
          if (u.id === userId) continue // skip self-notification for initiator
          await supabaseAdmin.from('notifications').insert({
            recipient_id: u.id,
            notification_type_id: 'inspection_created',
            title: 'Batch Inspection Created',
            message: `A new batch inspection (${requestNumber}) has been created and requires your involvement. Please review the inspection batches on your dashboard.`,
            severity: 'INFO',
            data: { inspection_id: inspectionRequest.id, request_number: requestNumber },
          })
        }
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
