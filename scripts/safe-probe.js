// Lightweight safe probe to fetch stock_transfer_requests using env from .env.local when needed
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

function loadEnvFile() {
  const envPath = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return

  const content = fs.readFileSync(envPath, 'utf8')
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=]+)=(.*)$/)
    if (!match) continue
    const key = match[1].trim()
    const value = match[2].trim().replace(/^['"]|['"]$/g, '')
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

async function main() {
  loadEnvFile()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars')
    process.exit(2)
  }

  const supabase = createClient(url, key)

  const fields = [
    'id',
    'status',
    'approved_by',
    'issued_by',
    'received_by',
    'reason',
    'from_district_id',
    'to_district_id',
    'created_at'
  ].join(',')

  try {
    // We can't import utils in Node easily without transpile; replicate minimal logic
    let currentFields = fields.split(',').map(s => s.trim()).filter(Boolean)
    while (currentFields.length > 0) {
      try {
        const sel = currentFields.join(',')
        const { data, error } = await supabase.from('stock_transfer_requests').select(sel).order('created_at', { ascending: false }).limit(10)
        if (error) throw error
        console.log(JSON.stringify({ selected: currentFields, data }, null, 2))
        return
      } catch (err) {
        const msg = String((err && err.message) || err).toLowerCase()
        const offending = currentFields.find((c) => msg.includes(c.toLowerCase()) && msg.includes('does not exist'))
        if (!offending) {
          console.error('Probe failed:', err)
          process.exit(1)
        }
        console.warn('Column missing, removing from select and retrying:', offending)
        currentFields = currentFields.filter(c => c !== offending)
      }
    }

    console.error('No selectable columns remaining')
    process.exit(1)
  } catch (err) {
    console.error('Unexpected error during probe:', err)
    process.exit(1)
  }
}

main()
