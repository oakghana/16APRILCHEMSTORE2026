#!/usr/bin/env node

/**
 * Guarded transactional data reset runner.
 *
 * Runs scripts/reset-transactional-data.sql using psql and requires
 * double confirmation unless --yes is provided.
 *
 * Usage:
 *   npm run reset:transactions
 *   npm run reset:transactions -- --yes
 *
 * Required env (first one found):
 *   - DATABASE_URL
 *   - SUPABASE_DB_URL
 *   - POSTGRES_URL
 */

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const args = process.argv.slice(2)
const autoYes = args.includes('--yes') || args.includes('-y')

const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL
const sqlFilePath = resolve(process.cwd(), 'scripts', 'reset-transactional-data.sql')

function fail(message) {
  console.error(`\n❌ ${message}`)
  process.exit(1)
}

function run(command, commandArgs, options = {}) {
  return spawnSync(command, commandArgs, {
    stdio: 'inherit',
    shell: false,
    ...options,
  })
}

function hasPsql() {
  const check = spawnSync('psql', ['--version'], { stdio: 'ignore', shell: false })
  return check.status === 0
}

async function confirmDestructiveAction() {
  const rl = createInterface({ input, output })
  try {
    console.log('\n╔═══════════════════════════════════════════════════════════════════════╗')
    console.log('║              CHEMSTORE TRANSACTIONAL RESET (GUARDED)                ║')
    console.log('╚═══════════════════════════════════════════════════════════════════════╝\n')

    console.log('This will CLEAR transactional data, including:')
    console.log('  • requisitions, chemical transactions, confirmations, messages, and notifications')
    console.log('  • receipts, usage, issuances, transfers, workflow logs, and audit rows')
    console.log('  • stock balances reset to zero (master stock rows preserved)\n')

    console.log('This will KEEP lookup and identity data, including:')
    console.log('  • auth users/sessions, qcc_users, user_roles, chemicals, and lookup/master data\n')

    const first = await rl.question('Type "yes" to continue: ')
    if (first.trim().toLowerCase() !== 'yes') {
      console.log('\nCancelled. No changes were applied.')
      process.exit(0)
    }

    const second = await rl.question('Final confirmation: type "RESET TRANSACTIONS" to execute: ')
    if (second.trim() !== 'RESET TRANSACTIONS') {
      console.log('\nCancelled. No changes were applied.')
      process.exit(0)
    }
  } finally {
    rl.close()
  }
}

async function main() {
  if (!existsSync(sqlFilePath)) {
    fail(`SQL reset file not found: ${sqlFilePath}`)
  }

  if (!databaseUrl) {
    fail('Missing database URL. Set DATABASE_URL (or SUPABASE_DB_URL / POSTGRES_URL) and retry.')
  }

  if (!hasPsql()) {
    fail('psql is not installed or not in PATH. Install PostgreSQL client tools to use this command.')
  }

  if (!autoYes) {
    await confirmDestructiveAction()
  }

  console.log('\nRunning transactional reset SQL...')

  const result = run('psql', [databaseUrl, '-v', 'ON_ERROR_STOP=1', '-f', sqlFilePath])

  if (result.status !== 0) {
    fail('Transactional reset failed. See psql output above.')
  }

  console.log('\n✅ Transactional reset completed successfully.')
}

main().catch((error) => {
  fail(error?.message || String(error))
})
