import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminRole, isCentralKeeperRole, isHeadOfficeExecutiveRole } from '@/lib/role-utils'

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

async function adjustStock(
  supabase: any,
  locationId: number,
  chemicalId: number,
  quantityChange: number,
  timestamp: string
) {
  const { data: stockRow, error: fetchError } = await supabase
    .from('chemical_stock')
    .select('id, current_stock')
    .eq('chemical_id', chemicalId)
    .eq('location_id', locationId)
    .maybeSingle()

  if (fetchError) throw new Error(fetchError.message)

  const currentStock = Number(stockRow?.current_stock || 0)
  const newStock = currentStock + quantityChange
  if (newStock < 0) {
    throw new Error(`Insufficient stock at location ${locationId}`)
  }

  if (stockRow?.id) {
    const { error: updateError } = await supabase
      .from('chemical_stock')
      .update({
        current_stock: newStock,
        last_updated: timestamp,
      })
      .eq('id', stockRow.id)

    if (updateError) throw new Error(updateError.message)
  } else {
    const { error: insertError } = await supabase
      .from('chemical_stock')
      .insert({
        location_id: locationId,
        chemical_id: chemicalId,
        current_stock: newStock,
        minimum_level: 0,
        last_updated: timestamp,
      })

    if (insertError) throw new Error(insertError.message)
  }

  return { oldStock: currentStock, newStock }
}

/**
 * This API handles allocation confirmations and triggers stock deductions
 * Called when an allocation is confirmed/approved
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { allocation_id, processedByUserId } = body

    const allocationId = Number(allocation_id)
    const actorId = Number(processedByUserId)

    console.log('[v0] Allocation confirmation webhook:', {
      allocation_id: allocationId,
      processedByUserId: actorId,
    })

    if (!allocationId || !actorId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const supabase = getSupabaseAdmin()

    const { data: actor, error: actorError } = await supabase
      .from('qcc_users')
      .select('id, status, is_deactivated, user_roles(name)')
      .eq('id', actorId)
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
      return NextResponse.json({ error: 'Not authorized to process allocations' }, { status: 403 })
    }

    // Get the allocation details to determine source location
    const { data: allocation, error: fetchError } = await supabase
      .from('chemical_allocations')
      .select('*')
      .eq('id', allocationId)
      .single()

    if (fetchError || !allocation) {
      console.error('[v0] Allocation not found:', fetchError)
      return NextResponse.json({ error: 'Allocation not found' }, { status: 404 })
    }

    console.log('[v0] Allocation details:', allocation)

    if (allocation.status === 'stock_deducted') {
      return NextResponse.json({
        success: true,
        message: 'Allocation stock was already processed',
        allocation_id: allocationId,
        alreadyProcessed: true,
      })
    }

    if (!['confirmed', 'approved'].includes(String(allocation.status || '').toLowerCase())) {
      return NextResponse.json({ error: 'Allocation not ready for stock deduction' }, { status: 400 })
    }

    // Deduct stock from source location (where it's allocated FROM)
    const sourceLocationId = Number(allocation.from_location_id || allocation.location_id)
    const destinationLocationId = Number(allocation.to_location_id || 0)
    const chemicalId = Number(allocation.chemical_id || 0)
    const quantityAllocated = Number(allocation.quantity_allocated || 0)
    const timestamp = new Date().toISOString()

    if (!sourceLocationId || !chemicalId || quantityAllocated <= 0) {
      return NextResponse.json({ error: 'Allocation record is incomplete' }, { status: 400 })
    }

    const deductionData = await adjustStock(supabase, sourceLocationId, chemicalId, -quantityAllocated, timestamp)

    // Add stock to destination location (if different)
    try {
      if (destinationLocationId && destinationLocationId !== sourceLocationId) {
        await adjustStock(supabase, destinationLocationId, chemicalId, quantityAllocated, timestamp)
      }
    } catch (additionError: any) {
      await adjustStock(supabase, sourceLocationId, chemicalId, quantityAllocated, timestamp).catch(() => null)
      return NextResponse.json({ error: additionError.message || 'Failed to add stock to destination' }, { status: 400 })
    }

    // Update allocation status to reflect stock deduction
    const { error: updateError } = await supabase
      .from('chemical_allocations')
      .update({
        status: 'stock_deducted',
        updated_at: timestamp,
      })
      .eq('id', allocationId)

    if (updateError) {
      console.warn('[v0] Warning: Could not update allocation status:', updateError)
    }

    await supabase
      .from('audit_logs')
      .insert({
        action: 'ALLOCATION_STOCK_PROCESSED',
        table_name: 'chemical_allocations',
        record_id: allocationId,
        user_id: actorId,
        description: `${actorRoleName} processed stock movement for allocation ${allocationId}`,
        new_values: {
          status: 'stock_deducted',
          source_location_id: sourceLocationId,
          destination_location_id: destinationLocationId || null,
          chemical_id: chemicalId,
          quantity_allocated: quantityAllocated,
        },
        created_at: timestamp,
      })
      .catch(() => null)

    return NextResponse.json(
      {
        success: true,
        message: 'Stock deduction processed for allocation',
        allocation_id: allocationId,
        old_stock: deductionData.old_stock,
        new_stock: deductionData.new_stock,
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[v0] Allocation webhook error:', error)
    return NextResponse.json(
      { error: error.message || 'Allocation processing failed' },
      { status: 500 }
    )
  }
}
