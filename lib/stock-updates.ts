import { createClient } from '@supabase/supabase-js'

/**
 * Handles stock deduction for allocations, issuances, and receipts
 * Also creates audit logs in location_stock_logs table
 */
export async function updateStockForTransaction(
  transactionType: 'allocation' | 'issuance' | 'receipt' | 'return',
  data: {
    location_id: number
    chemical_id: number
    quantity_change: number // Positive for receipts/allocations, negative for issuances/returns
    reference_id: string // ID of the allocation/issuance/receipt
    reference_type: string // 'allocation' | 'issuance' | 'receipt' | 'material_return'
    approval_status?: 'approved' | 'pending' | 'rejected'
    approval_required?: boolean
    remarks?: string
  }
) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    console.log('[v0] updateStockForTransaction called:', { transactionType, data })

    // Check if approval is required but not yet given
    if (data.approval_required && data.approval_status !== 'approved') {
      console.log('[v0] Stock deduction pending approval:', data.reference_id)
      return { success: true, pending: true, message: 'Stock deduction pending approval' }
    }

    // Get current stock for this chemical at this location
    const { data: currentStock, error: fetchError } = await supabase
      .from('chemical_stock')
      .select('current_stock, minimum_level')
      .eq('location_id', data.location_id)
      .eq('chemical_id', data.chemical_id)
      .single()

    if (fetchError) {
      console.error('[v0] Error fetching current stock:', fetchError)
      // Try to create stock record if it doesn't exist
      const { data: newStock, error: createError } = await supabase
        .from('chemical_stock')
        .insert([
          {
            location_id: data.location_id,
            chemical_id: data.chemical_id,
            current_stock: Math.max(0, data.quantity_change),
            reserved_quantity: 0,
            minimum_level: 0,
            last_updated: new Date().toISOString(),
          },
        ])
        .select()
        .single()

      if (createError) {
        console.error('[v0] Error creating stock record:', createError)
        return { success: false, error: createError.message }
      }

      console.log('[v0] Created new stock record:', newStock)
    }

    // Calculate new stock level
    const oldStock = currentStock?.current_stock || 0
    const newStock = Math.max(0, oldStock + data.quantity_change)

    console.log('[v0] Stock update:', {
      location_id: data.location_id,
      chemical_id: data.chemical_id,
      old_stock: oldStock,
      quantity_change: data.quantity_change,
      new_stock: newStock,
    })

    // Update stock
    const { error: updateError } = await supabase
      .from('chemical_stock')
      .update({
        current_stock: newStock,
        last_updated: new Date().toISOString(),
      })
      .eq('location_id', data.location_id)
      .eq('chemical_id', data.chemical_id)

    if (updateError) {
      console.error('[v0] Error updating stock:', updateError)
      return { success: false, error: updateError.message }
    }

    // Create audit log entry in location_stock_logs
    const { error: logError } = await supabase
      .from('location_stock_logs')
      .insert([
        {
          location_id: data.location_id,
          chemical_id: data.chemical_id,
          transaction_type: transactionType,
          reference_id: data.reference_id,
          reference_type: data.reference_type,
          quantity_change: data.quantity_change,
          old_stock: oldStock,
          new_stock: newStock,
          approval_status: data.approval_status || 'auto',
          approval_required: data.approval_required || false,
          remarks: data.remarks,
          created_at: new Date().toISOString(),
        },
      ])

    if (logError) {
      console.warn('[v0] Warning: Could not create stock log:', logError)
      // Don't fail the transaction if logging fails
    }

    console.log('[v0] Stock updated successfully')
    return { success: true, old_stock: oldStock, new_stock: newStock }
  } catch (err: any) {
    console.error('[v0] Stock update error:', err)
    return { success: false, error: err.message }
  }
}

/**
 * Batch update stocks for multiple transactions
 */
export async function updateStockBatch(
  transactions: Array<{
    transactionType: 'allocation' | 'issuance' | 'receipt' | 'return'
    data: any
  }>
) {
  const results = []
  for (const tx of transactions) {
    const result = await updateStockForTransaction(tx.transactionType, tx.data)
    results.push(result)
  }
  return results
}

/**
 * Reverse a stock transaction (undo an issuance/allocation)
 */
export async function reverseStockTransaction(
  transactionType: string,
  referenceId: string
) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    console.log('[v0] Reversing stock transaction:', { transactionType, referenceId })

    // Find the original transaction log
    const { data: log, error: fetchError } = await supabase
      .from('location_stock_logs')
      .select('*')
      .eq('reference_id', referenceId)
      .eq('reference_type', transactionType)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (fetchError || !log) {
      console.error('[v0] Could not find transaction to reverse:', fetchError)
      return { success: false, error: 'Transaction not found' }
    }

    // Reverse the stock change (negate the quantity_change)
    const reverseResult = await updateStockForTransaction(transactionType, {
      location_id: log.location_id,
      chemical_id: log.chemical_id,
      quantity_change: -log.quantity_change, // Reverse the change
      reference_id: `${referenceId}-reversed`,
      reference_type: `${transactionType}-reversal`,
      remarks: `Reversal of ${referenceId}`,
    })

    return reverseResult
  } catch (err: any) {
    console.error('[v0] Error reversing transaction:', err)
    return { success: false, error: err.message }
  }
}
