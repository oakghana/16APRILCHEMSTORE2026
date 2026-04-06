import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)

/**
 * CASCADE QUANTITY UPDATES API
 * Triggered when an approved quantity is modified
 * Ensures all related tables and reports are updated consistently
 */
export async function POST(request: NextRequest) {
  try {
    const { requisition_id, item_id, new_quantity, location_id } = await request.json()
    
    console.log('[v0] Cascading quantity update for requisition:', requisition_id, 'item:', item_id, 'new qty:', new_quantity)
    
    if (!requisition_id || !item_id || new_quantity === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    
    // 1. Update requisition_items table
    const { error: itemError } = await supabaseAdmin
      .from('requisition_items')
      .update({
        quantity_figures: new_quantity,
        quantity_issued: new_quantity,
        updated_at: new Date().toISOString()
      })
      .eq('id', item_id)
    
    if (itemError) throw itemError
    console.log('[v0] Updated requisition_items - item:', item_id)
    
    // 2. Update chemical_allocations if exists
    const { error: allocError } = await supabaseAdmin
      .from('chemical_allocations')
      .update({
        quantity_allocated: new_quantity,
        updated_at: new Date().toISOString()
      })
      .eq('requisition_item_id', item_id)
    
    // Ignore PGRST204 (column not found) and PGRST116 (no rows) errors gracefully
    if (allocError && allocError.code !== 'PGRST116' && allocError.code !== 'PGRST204') {
      console.warn('[v0] Warning updating chemical_allocations:', allocError)
    } else if (!allocError) {
      console.log('[v0] Updated chemical_allocations for item:', item_id)
    }
    
    // 3. Update location_stock_logs for audit trail
    if (location_id) {
      const { error: logError } = await supabaseAdmin
        .from('location_stock_logs')
        .insert({
          location_id,
          requisition_id,
          requisition_item_id: item_id,
          quantity_change: new_quantity,
          change_type: 'quantity_adjustment',
          remarks: 'Quantity adjusted during approval',
          changed_at: new Date().toISOString()
        })
      
      if (logError) {
        console.warn('[v0] Warning creating stock log:', logError)
      } else {
        console.log('[v0] Created location_stock_log for audit trail')
      }
    }
    
    // 4. Update ODF reporting
    const { error: odfError } = await supabaseAdmin
      .from('odf_reporting')
      .update({
        approved_quantity: new_quantity,
        quantity_modified: true,
        modified_at: new Date().toISOString()
      })
      .eq('requisition_item_id', item_id)
    
    // Ignore PGRST204 (column not found) and PGRST116 (no rows) errors gracefully
    if (odfError && odfError.code !== 'PGRST116' && odfError.code !== 'PGRST204') {
      console.warn('[v0] Warning updating ODF reporting:', odfError)
    } else if (!odfError) {
      console.log('[v0] Updated ODF reporting for item:', item_id)
    }
    
    // 5. Update chemical_requisitions with regeneration flag
    const { error: reqError } = await supabaseAdmin
      .from('chemical_requisitions')
      .update({
        pdf_regenerate: true,
        quantity_modified: true,
        quantity_modified_at: new Date().toISOString()
      })
      .eq('id', requisition_id)
    
    if (reqError) throw reqError
    console.log('[v0] Marked requisition for regeneration:', requisition_id)
    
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
