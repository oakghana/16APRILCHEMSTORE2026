import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

/**
 * This API handles allocation confirmations and triggers stock deductions
 * Called when an allocation is confirmed/approved
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { allocation_id, location_id, chemical_id, quantity_allocated, status } = body

    console.log('[v0] Allocation confirmation webhook:', {
      allocation_id,
      location_id,
      chemical_id,
      quantity_allocated,
      status,
    })

    if (!allocation_id || !location_id || !chemical_id || quantity_allocated === undefined) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Only process confirmed/approved allocations
    if (status !== 'confirmed' && status !== 'approved') {
      console.log('[v0] Allocation not in confirmed/approved status, skipping stock deduction')
      return NextResponse.json({ message: 'Allocation not ready for stock deduction' }, { status: 200 })
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Get the allocation details to determine source location
    const { data: allocation, error: fetchError } = await supabase
      .from('chemical_allocations')
      .select('*')
      .eq('id', allocation_id)
      .single()

    if (fetchError || !allocation) {
      console.error('[v0] Allocation not found:', fetchError)
      return NextResponse.json({ error: 'Allocation not found' }, { status: 404 })
    }

    console.log('[v0] Allocation details:', allocation)

    // Deduct stock from source location (where it's allocated FROM)
    const sourceLocationId = allocation.from_location_id || allocation.location_id
    
    const deductionRes = await fetch(
      `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/stock/deduct`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location_id: sourceLocationId,
          chemical_id,
          quantity_change: -quantity_allocated, // Negative for deduction
          reference_id: `allocation-${allocation_id}`,
          reference_type: 'allocation',
          approval_required: false,
          approval_status: 'approved',
          remarks: `Allocation to location ${location_id}`,
        }),
      }
    )

    const deductionData = await deductionRes.json()
    console.log('[v0] Stock deduction response:', deductionData)

    // Add stock to destination location (if different)
    if (location_id !== sourceLocationId && location_id) {
      const additionRes = await fetch(
        `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/stock/deduct`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            location_id,
            chemical_id,
            quantity_change: quantity_allocated, // Positive for addition
            reference_id: `allocation-${allocation_id}-receipt`,
            reference_type: 'allocation-receipt',
            approval_required: false,
            approval_status: 'approved',
            remarks: `Allocation received from location ${sourceLocationId}`,
          }),
        }
      )

      const additionData = await additionRes.json()
      console.log('[v0] Stock addition response:', additionData)
    }

    // Update allocation status to reflect stock deduction
    const { error: updateError } = await supabase
      .from('chemical_allocations')
      .update({
        status: 'stock_deducted',
        updated_at: new Date().toISOString(),
      })
      .eq('id', allocation_id)

    if (updateError) {
      console.warn('[v0] Warning: Could not update allocation status:', updateError)
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Stock deduction processed for allocation',
        allocation_id,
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
