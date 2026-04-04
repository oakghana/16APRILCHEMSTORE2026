/**
 * Utility to fetch chemical rates from store_receipt_vouchers table
 * Ensures PDF documents have accurate unit rates from actual receipts
 */

import { createClient } from '@/lib/supabase/client'

interface ChemicalRate {
  chemical_id: number
  chemical_name: string
  rate: number
  unit: string
  supplier_name: string
  batch_number: string
  expiry_date: string
  receipt_date: string
}

/**
 * Fetches the latest unit rate for a chemical from store_receipt_vouchers
 * Uses the most recent receipt to get the current rate
 */
export async function getChemicalRate(chemicalId: number): Promise<number> {
  try {
    const supabase = createClient()
    
    // Get the latest receipt voucher item for this chemical
    const { data, error } = await supabase
      .from('store_receipt_voucher_items')
      .select(`
        rate,
        unit_price,
        store_receipt_vouchers!inner(
          created_at,
          status
        )
      `)
      .eq('chemical_id', chemicalId)
      .order('store_receipt_vouchers(created_at)', { ascending: false })
      .limit(1)
      .single()
    
    if (error || !data) {
      // Fallback: try the chemicals table for preparation_rate
      const { data: chemData } = await supabase
        .from('chemicals')
        .select('preparation_rate, unit_price')
        .eq('id', chemicalId)
        .single()
      
      return chemData?.preparation_rate || chemData?.unit_price || 0
    }
    
    return data.rate || data.unit_price || 0
  } catch (err) {
    console.error('[v0] Error fetching chemical rate:', err)
    return 0
  }
}

/**
 * Fetches rates for multiple chemicals at once (batch operation)
 * Returns a map of chemical_id -> rate
 */
export async function getChemicalRates(chemicalIds: number[]): Promise<Map<number, number>> {
  const rateMap = new Map<number, number>()
  
  if (!chemicalIds.length) return rateMap
  
  try {
    const supabase = createClient()
    
    // Get all receipt voucher items for these chemicals
    const { data: receiptItems, error } = await supabase
      .from('store_receipt_voucher_items')
      .select(`
        chemical_id,
        rate,
        unit_price,
        created_at
      `)
      .in('chemical_id', chemicalIds)
      .order('created_at', { ascending: false })
    
    if (!error && receiptItems) {
      // Group by chemical_id and take the latest rate
      const latestRates = new Map<number, number>()
      receiptItems.forEach(item => {
        if (!latestRates.has(item.chemical_id)) {
          latestRates.set(item.chemical_id, item.rate || item.unit_price || 0)
        }
      })
      
      latestRates.forEach((rate, chemId) => rateMap.set(chemId, rate))
    }
    
    // For any missing chemicals, try the chemicals table
    const missingIds = chemicalIds.filter(id => !rateMap.has(id))
    if (missingIds.length > 0) {
      const { data: chemData } = await supabase
        .from('chemicals')
        .select('id, preparation_rate, unit_price')
        .in('id', missingIds)
      
      chemData?.forEach(chem => {
        rateMap.set(chem.id, chem.preparation_rate || chem.unit_price || 0)
      })
    }
    
    return rateMap
  } catch (err) {
    console.error('[v0] Error fetching chemical rates:', err)
    return rateMap
  }
}

/**
 * Fetches detailed chemical rate info including supplier and batch details
 * Useful for displaying in view pages
 */
export async function getChemicalRateDetails(chemicalId: number): Promise<ChemicalRate | null> {
  try {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('store_receipt_voucher_items')
      .select(`
        chemical_id,
        rate,
        unit_price,
        quantity,
        unit,
        store_receipt_vouchers!inner(
          id,
          voucher_number,
          batch_number,
          supplier_id,
          expiry_date,
          voucher_date,
          created_at,
          suppliers(name)
        ),
        chemicals(name, measurement_unit)
      `)
      .eq('chemical_id', chemicalId)
      .order('store_receipt_vouchers(created_at)', { ascending: false })
      .limit(1)
      .single()
    
    if (error || !data) return null
    
    return {
      chemical_id: data.chemical_id,
      chemical_name: (data.chemicals as any)?.name || '',
      rate: data.rate || data.unit_price || 0,
      unit: data.unit || (data.chemicals as any)?.measurement_unit || '',
      supplier_name: (data.store_receipt_vouchers as any)?.suppliers?.name || '',
      batch_number: (data.store_receipt_vouchers as any)?.batch_number || '',
      expiry_date: (data.store_receipt_vouchers as any)?.expiry_date || '',
      receipt_date: (data.store_receipt_vouchers as any)?.voucher_date || '',
    }
  } catch (err) {
    console.error('[v0] Error fetching chemical rate details:', err)
    return null
  }
}

/**
 * Formats currency in Ghanaian Cedi format with proper comma separators
 * e.g., 1200.00 -> "GH₵ 1,200.00"
 */
export function formatGhanaianCurrency(amount: number): string {
  return `GH₵ ${amount.toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`
}

/**
 * Formats just the number with comma separators
 * e.g., 1200.00 -> "1,200.00"
 */
export function formatCurrencyNumber(amount: number): string {
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
}
