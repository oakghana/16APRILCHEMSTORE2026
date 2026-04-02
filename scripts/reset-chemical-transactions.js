import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseKey) {
  console.error('[v0] Missing Supabase credentials')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

// All chemical transaction tables to delete
const chemicalTables = [
  'chemical_requisitions',
  'requisition_items',
  'chemical_issuances',
  'issuance_items',
  'issuance_confirmations',
  'chemical_receipts',
  'chemical_usage',
  'chemical_usage_log',
  'chemical_usage_approvals',
  'chemical_stock',
  'chemical_batch_inspections',
  'chemical_inspections',
  'staff_issuances',
  'staff_usage_records',
  'material_returns',
  'material_return_items',
  'waybills',
  'waybill_items',
  'stock_transfer_requests',
  'stock_restock_requests',
  'inspection_requests',
  'inspection_entries',
  'inspection_batches',
  'inspection_confirmations',
  'inspection_reports',
  'preparation_rates',
  'goods_return_requests',
  'goods_return_items',
  'goods_return_approvals',
  'goods_return_logs',
  'store_receipt_vouchers',
  'store_receipt_voucher_items',
  'store_issue_vouchers_new',
  'issuance_records',
  'storekeeper_requests',
  'approval_workflows',
  'approval_queue',
  'chemical_requests',
  'authorization_requests',
  'authorization_approvals',
]

async function resetChemicalData() {
  console.log('[v0] Starting chemical data reset...')
  let totalDeleted = 0
  const results = []

  for (const table of chemicalTables) {
    try {
      // Get count
      const { count, error: countError } = await supabase
        .from(table)
        .select('id', { count: 'exact', head: true })

      if (countError) {
        console.error(`[v0] Error counting ${table}:`, countError.message)
        results.push({ table, status: 'error', rows: 0, message: countError.message })
        continue
      }

      const rowCount = count || 0

      if (rowCount > 0) {
        // Delete all rows
        const { error: deleteError } = await supabase.from(table).delete().neq('id', null)

        if (deleteError) {
          console.error(`[v0] Error deleting from ${table}:`, deleteError.message)
          results.push({ table, status: 'error', rows: rowCount, message: deleteError.message })
        } else {
          console.log(`[v0] Deleted ${rowCount} rows from ${table}`)
          results.push({ table, status: 'success', rows: rowCount })
          totalDeleted += rowCount
        }
      } else {
        console.log(`[v0] ${table}: no rows to delete`)
        results.push({ table, status: 'empty', rows: 0 })
      }
    } catch (err) {
      console.error(`[v0] Exception processing ${table}:`, err)
      results.push({ table, status: 'exception', rows: 0, message: String(err) })
    }
  }

  console.log('\n[v0] RESET SUMMARY')
  console.log('='.repeat(60))
  const successful = results.filter(r => r.status === 'success')
  const failed = results.filter(r => r.status === 'error')
  const empty = results.filter(r => r.status === 'empty')

  console.log(`Total deleted: ${totalDeleted} rows`)
  console.log(`Tables cleaned: ${successful.length}`)
  console.log(`Tables with errors: ${failed.length}`)
  console.log(`Empty tables: ${empty.length}`)

  if (successful.length > 0) {
    console.log('\nSuccessfully deleted from:')
    successful.forEach(r => console.log(`  ✓ ${r.table}: ${r.rows} rows`))
  }

  if (failed.length > 0) {
    console.log('\nFailed to delete from:')
    failed.forEach(r => console.log(`  ✗ ${r.table}: ${r.message}`))
  }

  console.log('\nReset complete!')
}

resetChemicalData().catch(console.error)
