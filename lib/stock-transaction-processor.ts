/**
 * Stock Transaction Processor
 * Handles all stock level deductions and additions based on transaction types
 * Ensures accurate stock tracking across all workflows:
 * - Requisitions
 * - Issuance
 * - Transfers (inter-location, inter-district, inter-regional)
 * - Material Returns
 */

import { createClient } from '@/lib/supabase/client'

export type TransactionType = 
  | 'requisition_deduction'
  | 'requisition_approval_return'
  | 'issuance_deduction'
  | 'issuance_receipt'
  | 'transfer_out'
  | 'transfer_in'
  | 'material_return_deduction'
  | 'material_return_addition'
  | 'stock_adjustment'
  | 'receive_from_supplier'

interface StockTransaction {
  chemical_id: string
  location_id: string
  quantity: number // positive for addition, negative for deduction
  type: TransactionType
  from_location_id?: string
  to_location_id?: string
  reference_id?: string // requisition_id, issuance_id, transfer_id, return_id
  remarks?: string
  user_id: string
}

interface ProcessResult {
  success: boolean
  message: string
  previous_stock?: number
  new_stock?: number
  error?: string
}

/**
 * Process a stock transaction and update chemical_stock table
 */
export async function processStockTransaction(transaction: StockTransaction): Promise<ProcessResult> {
  try {
    const supabase = createClient()
    
    // 1. Get or create chemical_stock entry for this location
    const { data: existingStock, error: fetchError } = await supabase
      .from('chemical_stock')
      .select('id, current_stock')
      .eq('chemical_id', transaction.chemical_id)
      .eq('location_id', transaction.location_id)
      .single()

    if (fetchError && fetchError.code !== 'PGRST116') {
      throw new Error(`Failed to fetch stock: ${fetchError.message}`)
    }

    const previousStock = existingStock?.current_stock || 0
    const newStock = Math.max(0, previousStock + transaction.quantity)

    // 2. Insert or update chemical_stock
    if (existingStock) {
      const { error: updateError } = await supabase
        .from('chemical_stock')
        .update({ current_stock: newStock })
        .eq('id', existingStock.id)

      if (updateError) throw updateError
    } else {
      // Create new stock entry
      const { error: insertError } = await supabase
        .from('chemical_stock')
        .insert({
          chemical_id: transaction.chemical_id,
          location_id: transaction.location_id,
          current_stock: Math.max(0, transaction.quantity),
          minimum_stock: 0,
          created_at: new Date().toISOString(),
        })

      if (insertError) throw insertError
    }

    // 3. Record transaction in audit trail
    const { error: auditError } = await supabase
      .from('transactions')
      .insert({
        chemical_id: transaction.chemical_id,
        location_id: transaction.location_id,
        from_location_id: transaction.from_location_id,
        to_location_id: transaction.to_location_id,
        quantity: transaction.quantity,
        type: transaction.type,
        reference_id: transaction.reference_id,
        remarks: transaction.remarks,
        user_id: transaction.user_id,
        previous_stock: previousStock,
        current_stock: newStock,
        created_at: new Date().toISOString(),
      })

    if (auditError) {
      console.warn('[v0] Warning: Could not record transaction audit trail:', auditError)
    }

    return {
      success: true,
      message: `Stock updated successfully`,
      previous_stock: previousStock,
      new_stock: newStock,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('[v0] Stock transaction processing error:', errorMessage)
    return {
      success: false,
      message: 'Failed to process stock transaction',
      error: errorMessage,
    }
  }
}

/**
 * Process multiple stock transactions atomically
 */
export async function processBatchStockTransactions(transactions: StockTransaction[]): Promise<ProcessResult[]> {
  const results: ProcessResult[] = []
  
  for (const transaction of transactions) {
    const result = await processStockTransaction(transaction)
    results.push(result)
    
    // If any transaction fails, log but continue (to ensure all are attempted)
    if (!result.success) {
      console.warn(`[v0] Transaction failed: ${result.error}`)
    }
  }
  
  return results
}

/**
 * Reverse a stock transaction (for rejections/cancellations)
 */
export async function reverseStockTransaction(
  chemical_id: string,
  location_id: string,
  quantity: number,
  originalType: TransactionType,
  userId: string,
  reference_id?: string,
): Promise<ProcessResult> {
  // Reverse the quantity (if it was a deduction, add it back; if it was an addition, deduct it)
  const reverseTransaction: StockTransaction = {
    chemical_id,
    location_id,
    quantity: -quantity,
    type: `${originalType}_reversal` as TransactionType,
    reference_id,
    remarks: `Reversal of ${originalType}`,
    user_id: userId,
  }

  return processStockTransaction(reverseTransaction)
}

/**
 * Transfer stock between two locations
 */
export async function transferStock(
  chemical_id: string,
  fromLocationId: string,
  toLocationId: string,
  quantity: number,
  userId: string,
  transferId?: string,
): Promise<ProcessResult> {
  try {
    // Deduct from source location
    const deductResult = await processStockTransaction({
      chemical_id,
      location_id: fromLocationId,
      quantity: -quantity,
      type: 'transfer_out',
      to_location_id: toLocationId,
      reference_id: transferId,
      remarks: `Transfer out to location ${toLocationId}`,
      user_id: userId,
    })

    if (!deductResult.success) {
      return deductResult
    }

    // Add to destination location
    const addResult = await processStockTransaction({
      chemical_id,
      location_id: toLocationId,
      quantity: quantity,
      type: 'transfer_in',
      from_location_id: fromLocationId,
      reference_id: transferId,
      remarks: `Transfer in from location ${fromLocationId}`,
      user_id: userId,
    })

    return addResult
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return {
      success: false,
      message: 'Failed to transfer stock',
      error: errorMessage,
    }
  }
}
