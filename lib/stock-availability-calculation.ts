/**
 * Stock Availability Calculation Utility
 * 
 * This utility helps calculate available stock considering both active and pending stock.
 * 
 * Stock Types:
 * - current_stock (active_stock): Stock that can be used for issuances
 * - pending_stock: Stock that is pending confirmation from receiving location
 * 
 * Usage Examples:
 * 
 * 1. Check if stock is available for new issuance (use active_stock only):
 *    const available = getActiveStock(chemicalStock)
 * 
 * 2. Show total stock info to user (active + pending):
 *    const total = getTotalStock(chemicalStock)
 *    const pending = getPendingStock(chemicalStock)
 * 
 * 3. Check stock balance for requisition:
 *    const canFulfill = getActiveStock(stock) >= requisitionQty
 */

export interface ChemicalStock {
  id: number
  chemical_id: number
  location_id: number
  current_stock: number  // Active stock available for use
  pending_stock?: number // Stock pending confirmation
  minimum_stock: number
  last_updated: string
}

/**
 * Get active stock (can be used for new issuances)
 */
export function getActiveStock(stock: ChemicalStock): number {
  return Math.max(0, stock.current_stock || 0)
}

/**
 * Get pending stock (waiting for receiving location confirmation)
 */
export function getPendingStock(stock: ChemicalStock): number {
  return Math.max(0, stock.pending_stock || 0)
}

/**
 * Get total stock (active + pending)
 */
export function getTotalStock(stock: ChemicalStock): number {
  return getActiveStock(stock) + getPendingStock(stock)
}

/**
 * Check if stock meets minimum requirement
 */
export function isBelowMinimum(stock: ChemicalStock): boolean {
  return getActiveStock(stock) < (stock.minimum_stock || 0)
}

/**
 * Check if stock can fulfill a requisition (only checks active stock)
 */
export function canFulfillRequisition(stock: ChemicalStock, requiredQty: number): boolean {
  return getActiveStock(stock) >= requiredQty
}

/**
 * Get stock status badge text
 */
export function getStockStatus(stock: ChemicalStock): string {
  const active = getActiveStock(stock)
  const pending = getPendingStock(stock)
  
  if (pending > 0) {
    return `${active} available (${pending} pending)`
  }
  
  if (active <= 0) {
    return 'Out of stock'
  }
  
  if (isBelowMinimum(stock)) {
    return `${active} (Low stock - min: ${stock.minimum_stock})`
  }
  
  return `${active} available`
}

/**
 * Format stock info for UI display
 */
export function formatStockInfo(stock: ChemicalStock): string {
  const total = getTotalStock(stock)
  const pending = getPendingStock(stock)
  
  if (pending > 0) {
    return `${total} total (${stock.current_stock} active, ${pending} pending confirmation)`
  }
  
  return `${total}`
}
