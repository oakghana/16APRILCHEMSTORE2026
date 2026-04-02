// Stock Adjustment Handler - Manages stock deduction after issuance approval
// Ensures real-time accuracy for decision-makers

import { createClient } from '@/lib/supabase/client'

interface StockAdjustmentRecord {
  chemical_id: number
  location_id: number
  quantity_issued: number
  previous_stock: number
  new_stock: number
  issuance_id?: string
  timestamp: string
  adjustment_type: 'issuance' | 'return' | 'adjustment'
  status: 'pending' | 'completed' | 'failed'
  error_message?: string
}

interface IssuanceItem {
  chemical_id?: number
  chemical_name?: string
  description?: string
  quantity: number
  unit?: string
  rate?: number
}

/**
 * Adjust stock levels after issuance is confirmed
 * Called when an issuance record reaches 'confirmed' status
 */
export async function adjustStockAfterIssuance(
  issuanceId: string,
  items: IssuanceItem[],
  locationId: number,
  notes?: string
): Promise<{
  success: boolean
  adjustments: StockAdjustmentRecord[]
  errors: string[]
}> {
  const supabase = createClient()
  const adjustments: StockAdjustmentRecord[] = []
  const errors: string[] = []

  try {
    for (const item of items) {
      try {
        // Find the chemical ID
        let chemicalId = item.chemical_id
        
        if (!chemicalId && (item.chemical_name || item.description)) {
          const searchTerm = item.chemical_name || item.description || ''
          const { data: chemicals } = await supabase
            .from('chemicals')
            .select('id')
            .ilike('name', `%${searchTerm}%`)
            .limit(1)
          
          if (chemicals && chemicals.length > 0) {
            chemicalId = chemicals[0].id
          }
        }
        
        if (!chemicalId) {
          errors.push(`Could not find chemical ID for: ${item.description || item.chemical_name}`)
          continue
        }
        
        // Get current stock
        const { data: stockData, error: fetchError } = await supabase
          .from('chemical_stock')
          .select('id, current_stock')
          .eq('chemical_id', chemicalId)
          .eq('location_id', locationId)
          .single()
        
        if (fetchError) {
          errors.push(`Could not fetch stock for chemical ${item.description}: ${fetchError.message}`)
          continue
        }
        
        if (!stockData) {
          errors.push(`No stock record found for chemical ${item.description} at location ${locationId}`)
          continue
        }
        
        const previousStock = stockData.current_stock || 0
        const newStock = Math.max(0, previousStock - item.quantity)
        
        // Update chemical stock
        const { error: updateError } = await supabase
          .from('chemical_stock')
          .update({
            current_stock: newStock,
            last_adjusted_at: new Date().toISOString(),
            adjustment_reason: `Issuance confirmed: ${notes || 'Standard issuance'}`,
          })
          .eq('id', stockData.id)
        
        if (updateError) {
          errors.push(`Failed to update stock for ${item.description}: ${updateError.message}`)
          continue
        }
        
        // Create audit log
        const { error: auditError } = await supabase
          .from('stock_adjustment_logs')
          .insert({
            chemical_id: chemicalId,
            location_id: locationId,
            quantity_adjusted: -item.quantity,
            previous_stock: previousStock,
            new_stock: newStock,
            adjustment_type: 'issuance',
            issuance_id: issuanceId,
            notes: notes || 'Automatic deduction after issuance confirmation',
            adjusted_by: null, // Will be set by RLS policy to current user
            adjusted_at: new Date().toISOString(),
          })
        
        if (auditError) {
          console.warn(`Could not create audit log: ${auditError.message}`)
          // Don't fail the operation if audit logging fails
        }
        
        adjustments.push({
          chemical_id: chemicalId,
          location_id: locationId,
          quantity_issued: item.quantity,
          previous_stock: previousStock,
          new_stock: newStock,
          issuance_id: issuanceId,
          timestamp: new Date().toISOString(),
          adjustment_type: 'issuance',
          status: 'completed',
        })
        
      } catch (itemError) {
        const message = itemError instanceof Error ? itemError.message : 'Unknown error'
        errors.push(`Error adjusting stock for ${item.description}: ${message}`)
      }
    }
    
    // Mark issuance as stock_deducted
    if (adjustments.length > 0) {
      try {
        await supabase
          .from('issuance_records')
          .update({
            stock_deducted: true,
            stock_deducted_at: new Date().toISOString(),
          })
          .eq('id', issuanceId)
      } catch (err) {
        console.warn('Could not mark issuance as stock_deducted:', err)
      }
    }
    
    return {
      success: errors.length === 0,
      adjustments,
      errors,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return {
      success: false,
      adjustments,
      errors: [...errors, `Batch adjustment failed: ${message}`],
    }
  }
}

/**
 * Get current stock levels with forecast after pending issuances
 * Helps managers make informed approval decisions
 */
export async function getStockWithForecast(
  chemicalId: number,
  locationId: number
): Promise<{
  currentStock: number
  pendingIssuances: number
  forecastedStock: number
  recentActivity: any[]
}> {
  const supabase = createClient()
  
  try {
    // Get current stock
    const { data: stock } = await supabase
      .from('chemical_stock')
      .select('current_stock')
      .eq('chemical_id', chemicalId)
      .eq('location_id', locationId)
      .single()
    
    const currentStock = stock?.current_stock || 0
    
    // Get pending issuances (not yet stock_deducted)
    const { data: pendingIssuances } = await supabase
      .from('issuance_records')
      .select('requisition_items(quantity)')
      .eq('status', 'pending')
      .eq('stock_deducted', false)
      .eq('location_id', locationId)
    
    const pendingQty = pendingIssuances?.reduce(
      (sum: number, rec: any) => sum + (rec.requisition_items?.reduce((s: number, item: any) => s + (item.quantity || 0), 0) || 0),
      0
    ) || 0
    
    // Get recent activity
    const { data: activity } = await supabase
      .from('stock_adjustment_logs')
      .select('*')
      .eq('chemical_id', chemicalId)
      .eq('location_id', locationId)
      .order('adjusted_at', { ascending: false })
      .limit(10)
    
    return {
      currentStock,
      pendingIssuances: pendingQty,
      forecastedStock: Math.max(0, currentStock - pendingQty),
      recentActivity: activity || [],
    }
  } catch (err) {
    console.error('Error getting stock forecast:', err)
    return {
      currentStock: 0,
      pendingIssuances: 0,
      forecastedStock: 0,
      recentActivity: [],
    }
  }
}

/**
 * Validate issuance request against current and forecasted stock
 */
export async function validateIssuanceAgainstStock(
  chemicalId: number,
  requestedQuantity: number,
  locationId: number,
  minimumThreshold: number = 0
): Promise<{
  valid: boolean
  currentStock: number
  forecastedStock: number
  canFulfill: boolean
  warnings: string[]
}> {
  const forecast = await getStockWithForecast(chemicalId, locationId)
  const warnings: string[] = []
  
  if (forecast.currentStock < requestedQuantity) {
    warnings.push(`Insufficient current stock. Have: ${forecast.currentStock}, Need: ${requestedQuantity}`)
  }
  
  if (forecast.forecastedStock - requestedQuantity < minimumThreshold) {
    warnings.push(`Issuance would drop stock below minimum threshold of ${minimumThreshold}`)
  }
  
  return {
    valid: warnings.length === 0,
    currentStock: forecast.currentStock,
    forecastedStock: forecast.forecastedStock,
    canFulfill: forecast.currentStock >= requestedQuantity,
    warnings,
  }
}
