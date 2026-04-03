// PDF Data Mapper - Transforms form data to PDF-ready format
// Handles all field name variations from different database sources

import { createClient } from '@/lib/supabase/client'

interface PDFField {
  source: string
  fallbacks: string[]
  defaultValue?: any
}

interface StoreIssueVoucherData {
  // Header fields
  voucherNumber?: string
  voucher_number?: string
  issueDate?: string
  department?: string
  location?: string
  locationId?: number
  issueTo?: string
  issue_to?: string
  requisitionNumber?: string
  requisition_number?: string
  from?: string
  from_source?: string
  supplier_name?: string
  
  // Location info
  receiving_location?: string
  receiving_location_id?: number
  account_of?: string
  location_name?: string
  
  // Items
  items?: Array<{
    id?: string
    quantity?: number
    quantity_figures?: number
    description?: string
    chemical_name?: string
    article?: string
    rate?: number
    unit_price?: number
    preparation_rate?: number
    amount?: number
    credit_to_head?: string
    credit_to_item?: string
    current_stock?: number
    stock_after_issuance?: number
  }>
  
  // Signatures & notes
  storekeeper_signature?: string
  notes?: string
  status?: string
}

/**
 * Normalizes store issue voucher data for PDF generation
 * Handles multiple field name variations from different sources
 */
export async function normalizeStoreIssueVoucherData(
  data: any
): Promise<StoreIssueVoucherData> {
  const supabase = createClient()
  
  console.log("[v0] Normalizing data with keys:", Object.keys(data))
  
  const normalized: StoreIssueVoucherData = {
    // Voucher header
    voucherNumber: data.voucherNumber || data.voucher_number || data.receipt_number || '',
    issueDate: data.issueDate || data.issue_date || data.voucher_date || new Date().toISOString().split('T')[0],
    department: data.department || data.dept || '',
    
    // From/Supplier info
    from_source: data.from_source || data.from_name || data.supplier_name || '',
    
    // Issue to
    issueTo: data.issueTo || data.issue_to || data.to_location || '',
    
    // Requisition
    requisitionNumber: data.requisitionNumber || data.requisition_number || '',
    
    // Receiving location
    receiving_location_id: data.receiving_location_id || data.location_id || null,
    receiving_location: data.receiving_location || data.location_name || '',
    account_of: data.account_of || data.location_name || '',
    
    // Signatures
    storekeeper_signature: data.storekeeper_signature || data.storekeeper || '',
    notes: data.notes || '',
    
    // Items - normalize each item
    items: (data.items || []).map((item: any) => ({
      quantity: item.quantity || item.quantity_figures || 0,
      description: item.description || item.chemical_name || item.article || '',
      rate: item.rate || item.unit_price || item.preparation_rate || 0,
      amount: (item.quantity || item.quantity_figures || 0) * (item.rate || item.unit_price || item.preparation_rate || 0),
      credit_to_head: item.credit_to_head || item.head || '',
      credit_to_item: item.credit_to_item || item.item || '',
      current_stock: item.current_stock || 0,
      stock_after_issuance: item.stock_after_issuance || 0,
    })),
  }
  
  // If receiving_location_id is set but receiving_location name is not, fetch it
  if (normalized.receiving_location_id && !normalized.receiving_location) {
    try {
      const { data: location } = await supabase
        .from('qcc_locations')
        .select('name')
        .eq('id', normalized.receiving_location_id)
        .single()
      
      if (location?.name) {
        normalized.receiving_location = location.name
        normalized.account_of = location.name
      }
    } catch (err) {
      console.warn('Could not fetch location name:', err)
    }
  }
  
  // Fetch chemical rates and stock levels for each item if not already present
  if (normalized.items && normalized.items.length > 0) {
    normalized.items = await Promise.all(
      normalized.items.map(async (item) => {
        // If rate is 0 or missing, try to fetch it
        if (!item.rate && item.description) {
          try {
            const { data: chemical } = await supabase
              .from('chemicals')
              .select('id')
              .ilike('name', `%${item.description}%`)
              .single()
            
            if (chemical) {
              const { data: stock } = await supabase
                .from('chemical_stock')
                .select('unit_price, current_stock')
                .eq('chemical_id', chemical.id)
                .eq('location_id', normalized.receiving_location_id || 1)
                .single()
              
              if (stock) {
                item.rate = stock.unit_price || item.rate
                item.current_stock = stock.current_stock || 0
              }
              
              // Fetch supplier information from the latest receipt for this chemical
              if (!normalized.from_source) {
                try {
                  const { data: latestReceipt } = await supabase
                    .from('chemical_receipts')
                    .select('suppliers(name)')
                    .eq('chemical_id', chemical.id)
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .single()
                  
                  if (latestReceipt?.suppliers?.name) {
                    normalized.from_source = latestReceipt.suppliers.name
                  }
                } catch (err) {
                  console.warn(`Could not fetch supplier for ${item.description}:`, err)
                }
              }
            }
          } catch (err) {
            console.warn(`Could not fetch rate for ${item.description}:`, err)
          }
        }
        
        // Recalculate amount after rate is populated
        item.amount = item.quantity * item.rate
        
        return item
      })
    )
  }
  
  return normalized
}

/**
 * Prepares complete PDF data object with all required fields populated
 */
export function preparePDFData(normalizedData: StoreIssueVoucherData, currentStock?: Record<string, number>) {
  return {
    ...normalizedData,
    items: (normalizedData.items || []).map((item, idx) => {
      const chemicalKey = `${item.description}-${normalizedData.receiving_location_id}`
      return {
        ...item,
        current_stock: currentStock?.[chemicalKey] || item.current_stock || 0,
        stock_after_issuance: (currentStock?.[chemicalKey] || item.current_stock || 0) - item.quantity,
      }
    }),
  }
}
