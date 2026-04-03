import { Database } from '@/types/supabase'

export type StoreIssueVoucher = Database['public']['Tables']['store_issue_vouchers_new']['Row']

export interface GroupedVoucher {
  voucher_number: string
  requisition_id: bigint | null
  issued_at: string
  department: string | null
  issue_to: string | null
  location_id: number | null
  station: string | null
  status: string
  total_items: number
  total_amount_ghc: number
  items: Array<{
    chemical_id: number
    chemical_name: string
    quantity: number
    unit_type: string
    unit_rate: number
  }>
  voucher_ids: bigint[]
}

/**
 * Group store issue vouchers by voucher_number and requisition_id to consolidate multiple records
 * @param vouchers - Array of vouchers from store_issue_vouchers_new
 * @returns Array of grouped vouchers with consolidated items
 */
export function groupVouchersByNumber(
  vouchers: StoreIssueVoucher[]
): GroupedVoucher[] {
  const grouped = new Map<string, GroupedVoucher>()

  vouchers.forEach((voucher) => {
    const key = `${voucher.voucher_number}|${voucher.requisition_id || 'none'}`

    if (!grouped.has(key)) {
      grouped.set(key, {
        voucher_number: voucher.voucher_number || '',
        requisition_id: voucher.requisition_id,
        issued_at: voucher.issued_at || '',
        department: voucher.department,
        issue_to: voucher.issue_to,
        location_id: voucher.location_id,
        station: voucher.station,
        status: voucher.status || 'pending',
        total_items: 0,
        total_amount_ghc: voucher.total_amount_ghc || 0,
        items: [],
        voucher_ids: [voucher.id],
      })
    } else {
      const existing = grouped.get(key)!
      existing.voucher_ids.push(voucher.id)
      existing.total_amount_ghc += voucher.total_amount_ghc || 0
    }
  })

  return Array.from(grouped.values())
}

/**
 * Enrich grouped vouchers with chemical details from joined data
 * @param groupedVouchers - Grouped vouchers
 * @param voucherChemicals - Array of voucher-chemical mappings with names and units
 * @returns Enriched grouped vouchers
 */
export function enrichGroupedVouchers(
  groupedVouchers: GroupedVoucher[],
  voucherChemicals: Array<{
    voucher_id: bigint
    chemical_id: number
    chemical_name?: string
    number_of_units?: number
    unit_type?: string
    unit_price?: number
  }>
): GroupedVoucher[] {
  return groupedVouchers.map((voucher) => {
    const chemicals = voucherChemicals.filter((vc) =>
      voucher.voucher_ids.includes(vc.voucher_id)
    )

    const uniqueChemicals = new Map<number, typeof chemicals[0]>()
    chemicals.forEach((chem) => {
      uniqueChemicals.set(chem.chemical_id, chem)
    })

    voucher.items = Array.from(uniqueChemicals.values()).map((chem) => ({
      chemical_id: chem.chemical_id,
      chemical_name: chem.chemical_name || `Chemical #${chem.chemical_id}`,
      quantity: chem.number_of_units || 0,
      unit_type: chem.unit_type || 'Unit',
      unit_rate: chem.unit_price || 0,
    }))

    voucher.total_items = voucher.items.length

    return voucher
  })
}
