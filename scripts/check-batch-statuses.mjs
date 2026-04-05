import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function checkBatchStatuses() {
  console.log('[v0] Checking inspection_batches table statuses...\n')

  // Get all batches with their statuses
  const { data: allBatches, error: err1 } = await supabase
    .from('inspection_batches')
    .select('id, batch_number, is_locked, individual_inspection_status, research_approval_status, created_at')
    .order('created_at', { ascending: false })

  if (err1) {
    console.error('[v0] Error fetching batches:', err1)
    return
  }

  console.log(`Total batches: ${allBatches.length}\n`)

  // Group by status
  const statusGroups = {
    'locked_with_null_approval': [],
    'locked_with_pending_approval': [],
    'unlocked_with_null_approval': [],
    'unlocked_with_pending_approval': [],
    'approved': [],
    'other': []
  }

  allBatches.forEach(batch => {
    if (batch.is_locked && batch.research_approval_status === null) {
      statusGroups['locked_with_null_approval'].push(batch)
    } else if (batch.is_locked && batch.research_approval_status === 'pending') {
      statusGroups['locked_with_pending_approval'].push(batch)
    } else if (!batch.is_locked && batch.research_approval_status === null) {
      statusGroups['unlocked_with_null_approval'].push(batch)
    } else if (!batch.is_locked && batch.research_approval_status === 'pending') {
      statusGroups['unlocked_with_pending_approval'].push(batch)
    } else if (batch.research_approval_status === 'approved') {
      statusGroups['approved'].push(batch)
    } else {
      statusGroups['other'].push(batch)
    }
  })

  // Print summary
  console.log('Status Summary:')
  console.log('=' .repeat(80))
  console.log(`\n1. LOCKED + NULL approval (should be for approval when unlocked): ${statusGroups['locked_with_null_approval'].length}`)
  statusGroups['locked_with_null_approval'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number} (inspection_status: ${b.individual_inspection_status})`)
  })

  console.log(`\n2. LOCKED + PENDING approval: ${statusGroups['locked_with_pending_approval'].length}`)
  statusGroups['locked_with_pending_approval'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number}`)
  })

  console.log(`\n3. UNLOCKED + NULL approval (READY FOR ADMIN APPROVAL): ${statusGroups['unlocked_with_null_approval'].length}`)
  statusGroups['unlocked_with_null_approval'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number} (inspection_status: ${b.individual_inspection_status})`)
  })

  console.log(`\n4. UNLOCKED + PENDING approval: ${statusGroups['unlocked_with_pending_approval'].length}`)
  statusGroups['unlocked_with_pending_approval'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number}`)
  })

  console.log(`\n5. APPROVED: ${statusGroups['approved'].length}`)
  statusGroups['approved'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number}`)
  })

  console.log(`\n6. OTHER statuses: ${statusGroups['other'].length}`)
  statusGroups['other'].slice(0, 3).forEach(b => {
    console.log(`   - ${b.batch_number} (approval: ${b.research_approval_status})`)
  })

  // Show all unique research_approval_status values
  const uniqueStatuses = [...new Set(allBatches.map(b => b.research_approval_status))]
  console.log(`\n\nAll unique research_approval_status values in database:`)
  uniqueStatuses.forEach(status => {
    const count = allBatches.filter(b => b.research_approval_status === status).length
    console.log(`  - "${status}" (${count} batches)`)
  })

  // Check if any unlocked batches have NULL approval status (these should show in admin approval tab)
  const readyForApproval = allBatches.filter(b => !b.is_locked && b.research_approval_status === null)
  console.log(`\n\nBatches READY FOR ADMIN APPROVAL (unlocked + null research_approval_status):`)
  console.log(`Count: ${readyForApproval.length}`)
  readyForApproval.forEach(b => {
    console.log(`  - ${b.batch_number} (individual_inspection_status: ${b.individual_inspection_status})`)
  })
}

checkBatchStatuses().catch(console.error)
