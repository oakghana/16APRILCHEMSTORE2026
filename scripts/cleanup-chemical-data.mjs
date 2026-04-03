#!/usr/bin/env node
/**
 * Chemical Data Cleanup Script
 * Deletes all chemical issuance and requisition records to start fresh
 * 
 * Usage:
 *   npm run cleanup:chemical-data
 *   or
 *   node scripts/cleanup-chemical-data.mjs
 * 
 * This script will prompt for confirmation before deleting data.
 * Always backup your database before running this script!
 */

import { createClient } from '@supabase/supabase-js'
import readline from 'readline'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey)

interface DeleteResult {
  table: string
  deleted: number
  error?: string
}

// Create readline interface for user confirmation
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

const question = (prompt: string): Promise<string> => {
  return new Promise(resolve => {
    rl.question(prompt, resolve)
  })
}

async function deleteData(table: string, filter?: { column: string; value: any }): Promise<DeleteResult> {
  try {
    let query = supabase.from(table).delete().select('id', { count: 'exact' })

    if (filter) {
      query = query.eq(filter.column, filter.value)
    }

    const { count, error } = await query

    if (error) {
      return { table, deleted: 0, error: error.message }
    }

    return { table, deleted: count || 0 }
  } catch (err) {
    return { table, deleted: 0, error: String(err) }
  }
}

async function main() {
  console.log('\n╔════════════════════════════════════════════════════════════╗')
  console.log('║   CHEMICAL ISSUANCE & REQUISITION DATA CLEANUP SCRIPT      ║')
  console.log('╚════════════════════════════════════════════════════════════╝\n')

  console.log('⚠️  WARNING: This script will DELETE all:')
  console.log('   • Chemical Requisitions')
  console.log('   • Chemical Issuances')
  console.log('   • Issuance Records & Store Issue Vouchers')
  console.log('   • Related confirmations, items, and tally entries')
  console.log('   • Approval workflows and audit trails\n')

  console.log('❌ This action CANNOT be undone without a database backup!\n')

  // Ask for confirmation
  const answer = await question('Do you want to proceed with the cleanup? (type "yes" to confirm): ')

  if (answer.toLowerCase() !== 'yes') {
    console.log('\n✓ Cleanup cancelled. No data was deleted.')
    rl.close()
    process.exit(0)
  }

  const secondConfirm = await question(
    'Are you absolutely sure? This will permanently delete all issuance and requisition data (type "YES" in uppercase): '
  )

  if (secondConfirm !== 'YES') {
    console.log('\n✓ Cleanup cancelled. No data was deleted.')
    rl.close()
    process.exit(0)
  }

  rl.close()

  console.log('\n🗑️  Starting cleanup process...\n')

  const results: DeleteResult[] = []

  // STEP 1: Delete dependent records first
  console.log('📋 STEP 1: Deleting dependent records...')

  const step1Deletions = [
    { table: 'issuance_confirmations' },
    { table: 'issuance_items' },
    { table: 'tally_entries' },
    { table: 'tally_cards' }
  ]

  for (const deletion of step1Deletions) {
    const result = await deleteData(deletion.table)
    results.push(result)
    console.log(`  ✓ ${deletion.table}: deleted ${result.deleted} records`)
    if (result.error) console.log(`    Error: ${result.error}`)
  }

  // STEP 2: Delete chemical issuances
  console.log('\n📋 STEP 2: Deleting chemical issuances...')
  const issuanceResult = await deleteData('chemical_issuances')
  results.push(issuanceResult)
  console.log(`  ✓ chemical_issuances: deleted ${issuanceResult.deleted} records`)
  if (issuanceResult.error) console.log(`    Error: ${issuanceResult.error}`)

  // STEP 3: Delete store issue vouchers & issuance records
  console.log('\n📋 STEP 3: Deleting store issue vouchers & issuance records...')
  const vouchersResult = await deleteData('store_issue_vouchers_new')
  results.push(vouchersResult)
  console.log(`  ✓ store_issue_vouchers_new: deleted ${vouchersResult.deleted} records`)

  const issuanceRecordsResult = await deleteData('issuance_records')
  results.push(issuanceRecordsResult)
  console.log(`  ✓ issuance_records: deleted ${issuanceRecordsResult.deleted} records`)

  // STEP 4: Delete requisition items
  console.log('\n📋 STEP 4: Deleting requisition items...')
  const reqItemsResult = await deleteData('requisition_items')
  results.push(reqItemsResult)
  console.log(`  ✓ requisition_items: deleted ${reqItemsResult.deleted} records`)

  // STEP 5: Delete chemical requisitions
  console.log('\n📋 STEP 5: Deleting chemical requisitions...')
  const requisitionsResult = await deleteData('chemical_requisitions')
  results.push(requisitionsResult)
  console.log(`  ✓ chemical_requisitions: deleted ${requisitionsResult.deleted} records`)

  // Summary
  console.log('\n╔════════════════════════════════════════════════════════════╗')
  console.log('║                    CLEANUP COMPLETE                         ║')
  console.log('╚════════════════════════════════════════════════════════════╝\n')

  const totalDeleted = results.reduce((sum, r) => sum + r.deleted, 0)
  console.log(`✓ Total records deleted: ${totalDeleted}`)
  console.log('\n📊 Deletion Summary:')

  results.forEach(r => {
    const status = r.error ? '❌' : '✓'
    console.log(`  ${status} ${r.table.padEnd(35)}: ${r.deleted} records`)
    if (r.error) console.log(`     Error: ${r.error}`)
  })

  console.log('\n✅ Your system is now ready for fresh testing/operations!')
  console.log('💾 Remember to backup your database regularly.\n')
}

// Run the cleanup
main().catch(err => {
  console.error('❌ Cleanup failed:', err)
  process.exit(1)
})
