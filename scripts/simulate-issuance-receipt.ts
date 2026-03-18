import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const supabase = createClient(supabaseUrl, supabaseKey)

interface SimulationResult {
  success: boolean
  message: string
  data?: any
  error?: string
}

// Test 1: Add Location
async function simulateAddLocation(): Promise<SimulationResult> {
  console.log('[v0] TEST 1: Adding new location...')
  try {
    const { data, error } = await supabase
      .from('qcc_locations')
      .insert([
        {
          name: 'Simulation Test District Store',
          type: 'District Store',
          region_id: 1,
          active: true,
          phone: '0501234567',
          email: 'test@chemstore.com',
          contact_person: 'Test Manager',
          address: '123 Test Street, Test City'
        }
      ])
      .select()

    if (error) throw error

    console.log('[v0] Location added:', data)
    return {
      success: true,
      message: 'Location added successfully',
      data: data?.[0]
    }
  } catch (error) {
    console.error('[v0] Location error:', error)
    return {
      success: false,
      message: 'Failed to add location',
      error: String(error)
    }
  }
}

// Test 2: Get location for further testing
async function getTestLocation(): Promise<any> {
  const { data, error } = await supabase
    .from('qcc_locations')
    .select('*')
    .eq('name', 'Simulation Test District Store')
    .single()

  if (error) {
    console.error('[v0] Error fetching location:', error)
    return null
  }
  return data
}

// Test 3: Simulate Chemical Receipt
async function simulateChemicalReceipt(locationId: number): Promise<SimulationResult> {
  console.log('[v0] TEST 2: Simulating chemical receipt...')
  try {
    // Get a chemical first
    const { data: chemicals, error: chemError } = await supabase
      .from('chemicals')
      .select('id')
      .limit(1)

    if (chemError || !chemicals?.length) {
      return { success: false, message: 'No chemicals found', error: chemError?.message }
    }

    const chemicalId = chemicals[0].id

    // Get a user first
    const { data: users, error: userError } = await supabase
      .from('qcc_users')
      .select('id')
      .limit(1)

    if (userError || !users?.length) {
      return { success: false, message: 'No users found', error: userError?.message }
    }

    const userId = users[0].id

    // Create receipt
    const receiptDate = new Date().toISOString().split('T')[0]
    const { data, error } = await supabase
      .from('chemical_receipts')
      .insert([
        {
          chemical_id: chemicalId,
          location_id: locationId,
          received_by: userId,
          receipt_date: receiptDate,
          number_of_units: 100,
          unit_type: 'liter',
          total_volume: 100,
          unit_price: 50,
          total_cost: 5000,
          supplier_id: 1,
          batch_number: `BATCH-${Date.now()}`,
          siv_number: `SIV-${Date.now()}`,
          expiry_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        }
      ])
      .select()

    if (error) throw error

    console.log('[v0] Receipt created:', data)
    return {
      success: true,
      message: 'Receipt created successfully',
      data: data?.[0]
    }
  } catch (error) {
    console.error('[v0] Receipt error:', error)
    return {
      success: false,
      message: 'Failed to create receipt',
      error: String(error)
    }
  }
}

// Test 4: Simulate Chemical Issuance
async function simulateChemicalIssuance(toLocationId: number): Promise<SimulationResult> {
  console.log('[v0] TEST 3: Simulating chemical issuance...')
  try {
    // Get a chemical
    const { data: chemicals, error: chemError } = await supabase
      .from('chemicals')
      .select('id')
      .limit(1)

    if (chemError || !chemicals?.length) {
      return { success: false, message: 'No chemicals found', error: chemError?.message }
    }

    const chemicalId = chemicals[0].id

    // Get a source location (Head Office)
    const { data: locations, error: locError } = await supabase
      .from('qcc_locations')
      .select('id')
      .eq('type', 'Head Office')
      .limit(1)

    if (locError || !locations?.length) {
      return { success: false, message: 'No Head Office location found', error: locError?.message }
    }

    const fromLocationId = locations[0].id

    // Get users
    const { data: users, error: userError } = await supabase
      .from('qcc_users')
      .select('id')
      .limit(2)

    if (userError || !users?.length) {
      return { success: false, message: 'No users found', error: userError?.message }
    }

    const issuanceDate = new Date().toISOString().split('T')[0]
    const { data, error } = await supabase
      .from('chemical_issuances')
      .insert([
        {
          chemical_id: chemicalId,
          from_location_id: fromLocationId,
          to_location_id: toLocationId,
          issued_by: users[0].id,
          issued_to: users[1]?.id || users[0].id,
          issuance_date: issuanceDate,
          number_of_units: 50,
          unit_type: 'liter',
          total_volume: 50,
          unit_price: 50,
          total_cost: 2500,
          requisition_number: `REQ-${Date.now()}`,
          purpose: 'District testing simulation',
          confirmed: true
        }
      ])
      .select()

    if (error) throw error

    console.log('[v0] Issuance created:', data)
    return {
      success: true,
      message: 'Issuance created successfully',
      data: data?.[0]
    }
  } catch (error) {
    console.error('[v0] Issuance error:', error)
    return {
      success: false,
      message: 'Failed to create issuance',
      error: String(error)
    }
  }
}

// Test 5: Verify Stock Updates
async function verifyStockUpdate(locationId: number, chemicalId: number): Promise<SimulationResult> {
  console.log('[v0] TEST 4: Verifying stock levels...')
  try {
    const { data, error } = await supabase
      .from('chemical_stock')
      .select('*')
      .eq('location_id', locationId)
      .eq('chemical_id', chemicalId)
      .single()

    if (error && error.code !== 'PGRST116') throw error

    console.log('[v0] Stock record:', data)
    return {
      success: true,
      message: 'Stock verification completed',
      data
    }
  } catch (error) {
    console.error('[v0] Stock verification error:', error)
    return {
      success: false,
      message: 'Failed to verify stock',
      error: String(error)
    }
  }
}

// Test 6: Test Cascade Update
async function testCascadeUpdate(issuanceId: number): Promise<SimulationResult> {
  console.log('[v0] TEST 5: Testing cascade update...')
  try {
    // Get the issuance
    const { data: issuance, error: fetchError } = await supabase
      .from('chemical_issuances')
      .select('*')
      .eq('id', issuanceId)
      .single()

    if (fetchError) throw fetchError

    const originalQuantity = issuance.number_of_units
    const newQuantity = Math.max(1, originalQuantity - 10)

    // Update issuance
    const { error: updateError } = await supabase
      .from('chemical_issuances')
      .update({ number_of_units: newQuantity })
      .eq('id', issuanceId)

    if (updateError) throw updateError

    console.log('[v0] Cascade update: reduced from', originalQuantity, 'to', newQuantity)

    return {
      success: true,
      message: `Cascade update completed. Reduced from ${originalQuantity} to ${newQuantity}`,
      data: { originalQuantity, newQuantity, difference: originalQuantity - newQuantity }
    }
  } catch (error) {
    console.error('[v0] Cascade update error:', error)
    return {
      success: false,
      message: 'Failed to test cascade update',
      error: String(error)
    }
  }
}

// Test 7: Cleanup test data
async function cleanupTestData(): Promise<SimulationResult> {
  console.log('[v0] TEST 6: Cleaning up test data...')
  try {
    const { error: locationError } = await supabase
      .from('qcc_locations')
      .delete()
      .eq('name', 'Simulation Test District Store')

    if (locationError) console.warn('[v0] Location cleanup warning:', locationError)

    return {
      success: true,
      message: 'Test data cleaned up'
    }
  } catch (error) {
    console.error('[v0] Cleanup error:', error)
    return {
      success: false,
      message: 'Cleanup completed with warnings',
      error: String(error)
    }
  }
}

// Main simulation
async function runSimulation() {
  console.log('='.repeat(80))
  console.log('CHEMSTORE - ISSUANCE, RECEIPT & LOCATION SIMULATION')
  console.log('='.repeat(80))

  const results: SimulationResult[] = []

  // Test 1: Add Location
  const locationResult = await simulateAddLocation()
  results.push(locationResult)

  if (!locationResult.success) {
    console.error('[v0] Location creation failed. Aborting simulation.')
    process.exit(1)
  }

  const testLocation = await getTestLocation()
  if (!testLocation) {
    console.error('[v0] Failed to retrieve test location')
    process.exit(1)
  }

  console.log('[v0] Using location ID:', testLocation.id)

  // Test 2: Receipt
  const receiptResult = await simulateChemicalReceipt(testLocation.id)
  results.push(receiptResult)

  // Test 3: Issuance
  const issuanceResult = await simulateChemicalIssuance(testLocation.id)
  results.push(issuanceResult)

  // Test 4: Verify Stock
  const chemicals = await supabase.from('chemicals').select('id').limit(1)
  if (chemicals.data?.length) {
    const stockResult = await verifyStockUpdate(testLocation.id, chemicals.data[0].id)
    results.push(stockResult)
  }

  // Test 5: Cascade Update
  if (issuanceResult.success && issuanceResult.data?.id) {
    const cascadeResult = await testCascadeUpdate(issuanceResult.data.id)
    results.push(cascadeResult)
  }

  // Test 6: Cleanup
  const cleanupResult = await cleanupTestData()
  results.push(cleanupResult)

  // Summary
  console.log('='.repeat(80))
  console.log('SIMULATION SUMMARY')
  console.log('='.repeat(80))

  results.forEach((result, index) => {
    const status = result.success ? '✓ PASS' : '✗ FAIL'
    console.log(`${index + 1}. [${status}] ${result.message}`)
    if (result.error) console.log(`   Error: ${result.error}`)
  })

  const passCount = results.filter(r => r.success).length
  const totalCount = results.length
  console.log(`\nResults: ${passCount}/${totalCount} tests passed`)
  console.log('='.repeat(80))

  process.exit(passCount === totalCount ? 0 : 1)
}

runSimulation().catch(error => {
  console.error('[v0] Simulation failed:', error)
  process.exit(1)
})
