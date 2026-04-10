/**
 * Tally Card Helper
 * Automatically creates and manages tally card entries when issuances and receipts occur.
 * The tally card tracks running balances for each chemical at each location.
 * 
 * Key rules:
 * - Issuance FROM a location = DEDUCTION from that location's tally
 * - Receipt TO a location = ADDITION to that location's tally
 * - "Head Office" and "Head Office-Nsawam Stores" are DIFFERENT locations
 */

import { createClient } from '@/lib/supabase/client'

interface TallyEntryInput {
  chemical_id: number
  location_id: number
  quantity: number
  entry_type: 'receipt' | 'issue' | 'adjustment'
  reference_number: string
  notes?: string
  recorded_by: number
}

interface TallyResult {
  success: boolean
  message: string
  tally_card_id?: number
  tally_entry_id?: number
  previous_balance?: number
  new_balance?: number
  error?: string
}

/**
 * Get or create a tally card for a specific chemical at a specific location
 */
export async function getOrCreateTallyCard(
  chemical_id: number,
  location_id: number,
  created_by: number,
  opening_balance: number = 0,
  opening_unit: string = 'Liters'
): Promise<{ card_id: number | null; error?: string }> {
  const supabase = createClient()
  
  try {
    // Check if tally card exists for this chemical + location
    const { data: existingCard, error: fetchError } = await supabase
      .from('tally_cards')
      .select('id')
      .eq('chemical_id', chemical_id)
      .eq('location_id', location_id)
      .eq('is_active', true)
      .maybeSingle()
    
    if (fetchError) {
      console.error('[TallyCard] Error fetching existing card:', fetchError)
      return { card_id: null, error: fetchError.message }
    }
    
    if (existingCard) {
      return { card_id: existingCard.id }
    }
    
    // Generate card number
    const cardNumber = `TC-${location_id}-${chemical_id}-${Date.now()}`
    
    // Create new tally card
    const { data: newCard, error: insertError } = await supabase
      .from('tally_cards')
      .insert({
        card_number: cardNumber,
        chemical_id,
        location_id,
        created_date: new Date().toISOString(),
        opening_balance,
        opening_unit,
        is_active: true,
        created_by,
        notes: 'Auto-created by system'
      })
      .select('id')
      .single()
    
    if (insertError) {
      const errorMsg = insertError?.message || JSON.stringify(insertError) || 'Unknown error creating tally card'
      console.error('[TallyCard] Error creating new card:', errorMsg)
      return { card_id: null, error: errorMsg }
    }
    
    console.log('[TallyCard] Created new tally card:', newCard.id, 'for chemical:', chemical_id, 'at location:', location_id)
    return { card_id: newCard.id }
  } catch (err: any) {
    const errorMsg = err?.message || JSON.stringify(err) || 'Unexpected error'
    console.error('[TallyCard] Unexpected error:', errorMsg)
    return { card_id: null, error: errorMsg }
  }
}

/**
 * Get the current balance from the most recent tally entry
 */
export async function getCurrentTallyBalance(card_id: number): Promise<number> {
  const supabase = createClient()
  
  const { data, error } = await supabase
    .from('tally_entries')
    .select('balance')
    .eq('card_id', card_id)
    .order('entry_date', { ascending: false })
    .limit(1)
    .maybeSingle()
  
  if (error || !data) {
    // If no entries, get opening balance from tally card
    const { data: card } = await supabase
      .from('tally_cards')
      .select('opening_balance')
      .eq('id', card_id)
      .single()
    
    return card?.opening_balance || 0
  }
  
  return data.balance || 0
}

/**
 * Create a tally entry (for issuance or receipt)
 * 
 * For ISSUANCE: pass entry_type='issue', quantity is the amount being issued
 * For RECEIPT: pass entry_type='receipt', quantity is the amount being received
 */
export async function createTallyEntry(input: TallyEntryInput): Promise<TallyResult> {
  const supabase = createClient()
  
  try {
    // 1. Get or create tally card
    const { card_id, error: cardError } = await getOrCreateTallyCard(
      input.chemical_id,
      input.location_id,
      input.recorded_by
    )
    
    if (!card_id || cardError) {
      return {
        success: false,
        message: 'Failed to get or create tally card',
        error: cardError
      }
    }
    
    // 2. Get current balance
    const currentBalance = await getCurrentTallyBalance(card_id)
    
    // 3. Calculate new balance based on entry type
    let newBalance: number
    let receipt_qty: number | null = null
    let issue_qty: number | null = null
    
    if (input.entry_type === 'receipt') {
      // Receipt = Addition
      receipt_qty = input.quantity
      newBalance = currentBalance + input.quantity
    } else if (input.entry_type === 'issue') {
      // Issue = Deduction
      issue_qty = input.quantity
      newBalance = Math.max(0, currentBalance - input.quantity) // Prevent negative
    } else {
      // Adjustment - could be positive or negative
      newBalance = currentBalance + input.quantity
      if (input.quantity > 0) {
        receipt_qty = input.quantity
      } else {
        issue_qty = Math.abs(input.quantity)
      }
    }
    
    // 4. Create tally entry
    const { data: entry, error: entryError } = await supabase
      .from('tally_entries')
      .insert({
        card_id,
        entry_date: new Date().toISOString(),
        entry_type: input.entry_type,
        receipt_qty,
        issue_qty,
        balance: newBalance,
        reference_number: input.reference_number,
        notes: input.notes || `Auto-generated ${input.entry_type} entry`,
        recorded_by: input.recorded_by,
        created_at: new Date().toISOString()
      })
      .select('id')
      .single()
    
    if (entryError) {
      console.error('[TallyCard] Error creating entry:', entryError)
      return {
        success: false,
        message: 'Failed to create tally entry',
        error: entryError.message
      }
    }
    
    console.log('[TallyCard] Created tally entry:', {
      card_id,
      entry_id: entry.id,
      type: input.entry_type,
      quantity: input.quantity,
      previous_balance: currentBalance,
      new_balance: newBalance
    })
    
    return {
      success: true,
      message: `Tally entry created successfully. Balance: ${currentBalance} → ${newBalance}`,
      tally_card_id: card_id,
      tally_entry_id: entry.id,
      previous_balance: currentBalance,
      new_balance: newBalance
    }
  } catch (err: any) {
    console.error('[TallyCard] Unexpected error creating entry:', err)
    return {
      success: false,
      message: 'Unexpected error creating tally entry',
      error: err.message
    }
  }
}

/**
 * Record an issuance in the tally card
 * This DEDUCTS from the FROM location's balance
 */
export async function recordIssuanceInTally(
  chemical_id: number,
  from_location_id: number,
  quantity: number,
  reference_number: string,
  recorded_by: number,
  notes?: string
): Promise<TallyResult> {
  console.log('[TallyCard] Recording issuance - DEDUCTION from location:', from_location_id)
  
  return createTallyEntry({
    chemical_id,
    location_id: from_location_id,
    quantity,
    entry_type: 'issue',
    reference_number,
    notes: notes || `Issuance: ${reference_number}`,
    recorded_by
  })
}

/**
 * Record a receipt in the tally card
 * This ADDS to the TO location's balance
 */
export async function recordReceiptInTally(
  chemical_id: number,
  to_location_id: number,
  quantity: number,
  reference_number: string,
  recorded_by: number,
  notes?: string
): Promise<TallyResult> {
  console.log('[TallyCard] Recording receipt - ADDITION to location:', to_location_id)
  
  return createTallyEntry({
    chemical_id,
    location_id: to_location_id,
    quantity,
    entry_type: 'receipt',
    reference_number,
    notes: notes || `Receipt: ${reference_number}`,
    recorded_by
  })
}

/**
 * Record a transfer between locations
 * This creates TWO entries:
 * 1. DEDUCTION from source location
 * 2. ADDITION to destination location
 */
export async function recordTransferInTally(
  chemical_id: number,
  from_location_id: number,
  to_location_id: number,
  quantity: number,
  reference_number: string,
  recorded_by: number,
  notes?: string
): Promise<{ from_result: TallyResult; to_result: TallyResult }> {
  console.log('[TallyCard] Recording transfer:', {
    chemical_id,
    from: from_location_id,
    to: to_location_id,
    qty: quantity
  })
  
  // Deduct from source
  const from_result = await recordIssuanceInTally(
    chemical_id,
    from_location_id,
    quantity,
    reference_number,
    recorded_by,
    `Transfer OUT to location ${to_location_id}: ${notes || ''}`
  )
  
  // Add to destination
  const to_result = await recordReceiptInTally(
    chemical_id,
    to_location_id,
    quantity,
    reference_number,
    recorded_by,
    `Transfer IN from location ${from_location_id}: ${notes || ''}`
  )
  
  return { from_result, to_result }
}
