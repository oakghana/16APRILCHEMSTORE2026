import { createClient } from '@/lib/supabase/client'

/**
 * Fetch the latest preparation rate for a chemical
 * @param chemicalId - The ID of the chemical
 * @returns The preparation rate or 0 if not found
 */
export async function getChemicalRate(chemicalId: number): Promise<number> {
  try {
    const supabase = createClient()
    
    // Try to fetch from preparation_rates first (most recent)
    const { data, error } = await supabase
      .from('preparation_rates')
      .select('preparation_rate')
      .eq('chemical_id', chemicalId)
      .eq('status', 'confirmed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!error && data?.preparation_rate) {
      return data.preparation_rate
    }

    // Fallback: try to get unit_price from chemical_stock
    const { data: stockData, error: stockError } = await supabase
      .from('chemical_stock')
      .select('unit_price')
      .eq('chemical_id', chemicalId)
      .not('unit_price', 'is', null)
      .limit(1)
      .maybeSingle()

    if (!stockError && stockData?.unit_price) {
      return stockData.unit_price
    }

    return 0
  } catch (error) {
    console.error(`Error fetching rate for chemical ${chemicalId}:`, error)
    return 0
  }
}

/**
 * Fetch rates for multiple chemicals at once
 * @param chemicalIds - Array of chemical IDs
 * @returns Map of chemical ID to rate
 */
export async function getChemicalRatesBatch(chemicalIds: number[]): Promise<Map<number, number>> {
  try {
    const supabase = createClient()
    const rateMap = new Map<number, number>()

    // Initialize all IDs with 0
    chemicalIds.forEach(id => rateMap.set(id, 0))

    if (chemicalIds.length === 0) return rateMap

    // Fetch from preparation_rates (most recent confirmed rates)
    const { data: ratesData, error: ratesError } = await supabase
      .from('preparation_rates')
      .select('chemical_id, preparation_rate')
      .in('chemical_id', chemicalIds)
      .eq('status', 'confirmed')
      .order('created_at', { ascending: false })

    if (!ratesError && ratesData) {
      const seen = new Set<number>()
      ratesData.forEach(row => {
        if (!seen.has(row.chemical_id) && row.preparation_rate) {
          rateMap.set(row.chemical_id, row.preparation_rate)
          seen.add(row.chemical_id)
        }
      })
    }

    // For chemicals without rates, try chemical_stock
    const missingIds = chemicalIds.filter(id => !rateMap.get(id) || rateMap.get(id) === 0)
    if (missingIds.length > 0) {
      const { data: stockData, error: stockError } = await supabase
        .from('chemical_stock')
        .select('chemical_id, unit_price')
        .in('chemical_id', missingIds)
        .not('unit_price', 'is', null)

      if (!stockError && stockData) {
        stockData.forEach(row => {
          if (row.unit_price && !rateMap.get(row.chemical_id)) {
            rateMap.set(row.chemical_id, row.unit_price)
          }
        })
      }
    }

    return rateMap
  } catch (error) {
    console.error('Error fetching batch chemical rates:', error)
    return new Map(chemicalIds.map(id => [id, 0]))
  }
}
