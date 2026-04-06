import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

/**
 * CASCADE QUANTITY UPDATES API - OPTIMIZED
 * Parallelized updates for better performance
 */
export async function POST(request: NextRequest) {
  try {
    const { requisition_id, item_id, new_quantity, location_id } = await request.json()
    
    if (!requisition_id || !item_id || new_quantity === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const timestamp = new Date().toISOString()
    
    // Execute all updates in parallel for performance
    const updatePromises = [
      // 1. Update requisition_items table
      supabaseAdmin
        .from('requisition_items')
        .update({
          quantity_figures: new_quantity,
          quantity_issued: new_quantity,
          updated_at: timestamp
        })
        .eq('id', item_id),
      
      // 2. Update chemical_allocations (if exists)
      supabaseAdmin
        .from('chemical_allocations')
        .update({
          quantity_allocated: new_quantity,
          updated_at: timestamp
        })
        .eq('requisition_item_id', item_id),
      
      // 3. Update ODF reporting (if exists)
      supabaseAdmin
        .from('odf_reporting')
        .update({
          approved_quantity: new_quantity,
          quantity_modified: true,
          modified_at: timestamp
        })
        .eq('requisition_item_id', item_id),
      
      // 4. Mark requisition for regeneration
      supabaseAdmin
        .from('chemical_requisitions')
        .update({
          pdf_regenerate: true,
          quantity_modified: true,
          quantity_modified_at: timestamp
        })
        .eq('id', requisition_id)
    ]

    // If location_id provided, also create stock log
    if (location_id) {
      updatePromises.push(
        supabaseAdmin
          .from('location_stock_logs')
          .insert({
            location_id,
            requisition_id,
            requisition_item_id: item_id,
            quantity_change: new_quantity,
            change_type: 'quantity_adjustment',
            remarks: 'Quantity adjusted during approval',
            changed_at: timestamp
          })
      )
    }

    // Wait for all updates in parallel
    const results = await Promise.allSettled(updatePromises)
    
    // Handle results and log any non-critical errors
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.warn(`[v0] Update ${index} failed:`, result.reason)
      }
    })
    
    return NextResponse.json({
      success: true,
      message: 'Quantity cascade update completed',
      requisition_id,
      item_id,
      new_quantity
    })
    
  } catch (error) {
    console.error('[v0] Cascade update error:', error)
    return NextResponse.json(
      { error: (error as Error).message || 'Cascade update failed' },
      { status: 500 }
    )
  }
}
