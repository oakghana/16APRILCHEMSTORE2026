import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'

function parseEnvFile(filePath) {
  const env = {}
  const raw = readFileSync(filePath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx <= 0) continue
    const key = trimmed.slice(0, idx).trim()
    let value = trimmed.slice(idx + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    env[key] = value
  }
  return env
}

function getReceiptQuantity(row) {
  const vol = Number(row.total_volume || 0)
  const wt = Number(row.total_weight || 0)
  const units = Number(row.number_of_units || 0)
  if (Number.isFinite(vol) && vol > 0) return vol
  if (Number.isFinite(wt) && wt > 0) return wt
  return Number.isFinite(units) ? units : 0
}

function round3(n) {
  return Math.round((Number(n) + Number.EPSILON) * 1000) / 1000
}

function parseArgs(argv) {
  const args = {
    location: '',
    apply: false,
    all: false,
  }

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--apply') {
      args.apply = true
      continue
    }
    if (token === '--all') {
      args.all = true
      continue
    }
    if (token === '--location' && argv[i + 1]) {
      args.location = argv[i + 1]
      i += 1
      continue
    }
  }
  return args
}

async function main() {
  const args = parseArgs(process.argv)
  if (!args.location && !args.all) {
    throw new Error('Provide either --location "Location Name" or --all')
  }

  const envPath = resolve(process.cwd(), '.env.local')
  const fileEnv = parseEnvFile(envPath)
  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || fileEnv.NEXT_PUBLIC_SUPABASE_URL || fileEnv.SUPABASE_URL
  const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || fileEnv.SUPABASE_SERVICE_ROLE_KEY

  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new Error('Supabase credentials not found in environment or .env.local')
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

  const { data: chemicals, error: chemicalsErr } = await supabase
    .from('chemicals')
    .select('id, name, measurement_unit')

  if (chemicalsErr) throw chemicalsErr

  const chemicalNameById = new Map((chemicals || []).map((c) => [Number(c.id), { name: c.name, unit: c.measurement_unit || 'units' }]))

  const { data: targetLocations, error: locationsErr } = args.all
    ? await supabase
        .from('qcc_locations')
        .select('id, name')
        .eq('active', true)
        .order('name', { ascending: true })
    : await supabase
        .from('qcc_locations')
        .select('id, name')
        .ilike('name', `%${args.location}%`)
        .eq('active', true)
        .limit(1)

  if (locationsErr) throw locationsErr

  const locations = Array.isArray(targetLocations) ? targetLocations : (targetLocations ? [targetLocations] : [])
  if (locations.length === 0) {
    throw new Error(args.all ? 'No active locations found' : `Location not found for filter: ${args.location}`)
  }

  const reconcileLocation = async (location) => {
    const locationId = Number(location.id)

    const [receiptsRes, issuancesRes, staffIssuancesRes, vouchersRes, stockRes] = await Promise.all([
    supabase
      .from('chemical_receipts')
      .select('chemical_id, number_of_units, total_volume, total_weight, is_deactivated')
      .eq('location_id', locationId)
      .neq('is_deactivated', true),
    supabase
      .from('chemical_issuances')
      .select('chemical_id, number_of_units, from_location_id, to_location_id, confirmed, is_deactivated')
      .or(`from_location_id.eq.${locationId},to_location_id.eq.${locationId}`)
      .neq('is_deactivated', true),
    supabase
      .from('staff_issuances')
      .select('chemical_id, quantity_issued, from_location_id, siv_number, status, is_deactivated')
      .eq('from_location_id', locationId)
      .neq('is_deactivated', true),
    supabase
      .from('store_issue_vouchers_new')
      .select('voucher_number, stock_deducted, location_id')
      .eq('location_id', locationId),
    supabase
      .from('chemical_stock')
      .select('id, chemical_id, current_stock, reserved_stock, minimum_stock, maximum_stock')
      .eq('location_id', locationId),
    ])

    if (receiptsRes.error) throw receiptsRes.error
    if (issuancesRes.error) throw issuancesRes.error
    if (staffIssuancesRes.error) throw staffIssuancesRes.error
    if (vouchersRes.error) throw vouchersRes.error
    if (stockRes.error) throw stockRes.error

    const stockByChemicalId = new Map((stockRes.data || []).map((s) => [Number(s.chemical_id), s]))

    const receiptsByChemical = new Map()
    for (const row of receiptsRes.data || []) {
      const chemId = Number(row.chemical_id || 0)
      if (!chemId) continue
      const qty = getReceiptQuantity(row)
      receiptsByChemical.set(chemId, round3((receiptsByChemical.get(chemId) || 0) + qty))
    }

    const issuedByChemical = new Map()
    const incomingByChemical = new Map()
    const staffIssuedByChemical = new Map()

    const voucherDeductedByNumber = new Map()
    for (const voucher of vouchersRes.data || []) {
      const key = String(voucher.voucher_number || '').trim()
      if (!key) continue
      voucherDeductedByNumber.set(key, Boolean(voucher.stock_deducted))
    }

    for (const row of issuancesRes.data || []) {
      const chemId = Number(row.chemical_id || 0)
      if (!chemId) continue
      const qty = Number(row.number_of_units || 0)
      if (Number(row.from_location_id || 0) === locationId) {
        issuedByChemical.set(chemId, round3((issuedByChemical.get(chemId) || 0) + qty))
      }
      if (Number(row.to_location_id || 0) === locationId && row.confirmed === true) {
        incomingByChemical.set(chemId, round3((incomingByChemical.get(chemId) || 0) + qty))
      }
    }

    for (const row of staffIssuancesRes.data || []) {
      const chemId = Number(row.chemical_id || 0)
      if (!chemId) continue

      const voucherNumber = String(row.siv_number || '').trim()
      const deducted = voucherNumber ? Boolean(voucherDeductedByNumber.get(voucherNumber)) : false
      if (!deducted) continue

      const qty = Number(row.quantity_issued || 0)
      staffIssuedByChemical.set(chemId, round3((staffIssuedByChemical.get(chemId) || 0) + qty))
    }

    const impactedChemicalIds = new Set([...receiptsByChemical.keys(), ...incomingByChemical.keys(), ...issuedByChemical.keys(), ...staffIssuedByChemical.keys()])
    const planRows = []

    for (const chemId of impactedChemicalIds) {
      const received = round3(receiptsByChemical.get(chemId) || 0)
      const incoming = round3(incomingByChemical.get(chemId) || 0)
      const issued = round3(issuedByChemical.get(chemId) || 0)
      const staffIssued = round3(staffIssuedByChemical.get(chemId) || 0)
      const expected = round3(Math.max(0, received + incoming - issued - staffIssued))
      const existing = stockByChemicalId.get(chemId)
      const current = round3(Number(existing?.current_stock || 0))
      const delta = round3(expected - current)

      planRows.push({
        chemId,
        chemical: chemicalNameById.get(chemId)?.name || `Chemical #${chemId}`,
        unit: chemicalNameById.get(chemId)?.unit || 'units',
        received,
        incoming,
        issued,
        staffIssued,
        expected,
        current,
        delta,
        stockId: existing?.id || null,
      })
    }

    planRows.sort((a, b) => a.chemical.localeCompare(b.chemical))

    console.log(`Location: ${location.name} (ID: ${locationId})`)
    console.log('Reconciliation plan (received - issued = expected):')
    for (const row of planRows) {
      console.log(`- ${row.chemical}: current=${row.current} ${row.unit}, expected=${row.expected} ${row.unit}, delta=${row.delta}`)
      console.log(`  receipts=${row.received}, incoming_confirmed=${row.incoming}, transfer_issuances=${row.issued}, staff_issuances=${row.staffIssued}`)
    }

    if (!args.apply) {
      return {
        locationName: location.name,
        locationId,
        planRows,
        changedRows: planRows.filter((row) => row.delta !== 0).length,
      }
    }

    const nowIso = new Date().toISOString()
    for (const row of planRows) {
      if (row.stockId) {
        const { error } = await supabase
          .from('chemical_stock')
          .update({
            current_stock: row.expected,
            last_updated: nowIso,
          })
          .eq('id', row.stockId)

        if (error) throw error
      } else if (row.expected > 0) {
        const { error } = await supabase
          .from('chemical_stock')
          .insert({
            chemical_id: row.chemId,
            location_id: locationId,
            current_stock: row.expected,
            reserved_stock: 0,
            minimum_stock: 0,
            maximum_stock: 0,
            last_updated: nowIso,
          })

        if (error) throw error
      }
    }

    console.log('Reconciliation applied successfully.')
    return {
      locationName: location.name,
      locationId,
      planRows,
      changedRows: planRows.filter((row) => row.delta !== 0).length,
    }
  }

  const summaries = []
  for (const location of locations) {
    const summary = await reconcileLocation(location)
    summaries.push(summary)
  }

  const changedLocations = summaries.filter((summary) => summary.changedRows > 0)
  console.log(`Processed ${summaries.length} location(s). ${changedLocations.length} location(s) had balance corrections.`)

  if (!args.apply) {
    console.log('Dry-run only. Re-run with --apply to write updates.')
  }
}

main().catch((err) => {
  console.error('Reconciliation failed:', err?.message || err)
  process.exit(1)
})
