/**
 * Utility to normalize and transform store receipt voucher data
 * Ensures all fields are properly mapped regardless of source
 */

export interface NormalizedStoreReceiptData {
  voucher_number: string
  receipt_number?: string
  voucher_date: string
  from_source: string
  from_name?: string
  supplier_name?: string
  receiving_location: string
  location_name?: string
  account_of?: string
  storekeeper_signature?: string
  items: NormalizedStoreReceiptItem[]
  notes?: string
  department?: string
  station?: string
}

export interface NormalizedStoreReceiptItem {
  id?: string
  quantity: number
  quantity_figures?: number
  description: string
  chemical_name?: string
  article?: string
  rate: number
  unit_price?: number
  preparation_rate?: number
  amount: number
  amount_cedis?: number
  credit_to_head: string
  credit_to_item: string
  ledger_folio?: string
}

/**
 * Normalizes receipt data from database or form
 * Handles multiple field name variations
 */
export function normalizeStoreReceiptData(rawData: any): NormalizedStoreReceiptData {
  const items = (rawData.items || []).map((item: any) => ({
    id: item.id,
    quantity: item.quantity || item.quantity_figures || 0,
    quantity_figures: item.quantity_figures || item.quantity || 0,
    description: item.description || item.chemical_name || item.article || '',
    chemical_name: item.chemical_name || item.description || '',
    article: item.article || item.description || '',
    rate: item.rate || item.unit_price || item.preparation_rate || 0,
    unit_price: item.unit_price || item.rate || 0,
    preparation_rate: item.preparation_rate || item.rate || 0,
    amount: item.amount || (item.quantity || item.quantity_figures || 0) * (item.rate || item.unit_price || 0),
    amount_cedis: item.amount_cedis || Math.floor(item.amount || 0),
    credit_to_head: item.credit_to_head || '',
    credit_to_item: item.credit_to_item || '',
    ledger_folio: item.ledger_folio || '',
  }))

  return {
    voucher_number: rawData.voucher_number || rawData.receipt_number || '',
    receipt_number: rawData.receipt_number || rawData.voucher_number,
    voucher_date: rawData.voucher_date || new Date().toISOString().split('T')[0],
    from_source: rawData.from_source || rawData.from_name || rawData.supplier_name || '',
    from_name: rawData.from_name || rawData.from_source || '',
    supplier_name: rawData.supplier_name || rawData.from_source || '',
    receiving_location: rawData.receiving_location || rawData.location_name || '',
    location_name: rawData.location_name || rawData.receiving_location || '',
    account_of: rawData.account_of || rawData.location_name || rawData.receiving_location || '',
    storekeeper_signature: rawData.storekeeper_signature || '',
    items: items,
    notes: rawData.notes || '',
    department: rawData.department || 'N/A',
    station: rawData.station || '',
  }
}

/**
 * Prepares data for PDF generation
 * Ensures all required fields are present with proper defaults
 */
export function preparePDFData(formData: any) {
  const normalized = normalizeStoreReceiptData(formData)
  
  return {
    ...normalized,
    // Ensure all fields that PDF expects are present
    from_name: normalized.from_source,
    supplier_name: normalized.from_source,
    receiving_location: normalized.receiving_location || normalized.location_name,
    location_name: normalized.receiving_location || normalized.location_name,
    account_of: normalized.account_of || normalized.receiving_location || normalized.location_name,
  }
}
