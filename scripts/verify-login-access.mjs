#!/usr/bin/env node
/**
 * Script to verify user status and inspector access
 * Run: node scripts/verify-login-access.mjs
 */

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('[ERROR] Missing Supabase credentials')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function verifyUserAccess() {
  console.log('[v0] Starting access verification...\n')

  try {
    // 1. Check exe@qccgh.com specifically
    console.log('=== Checking exe@qccgh.com ===')
    const { data: exeUser, error: exeError } = await supabase
      .from('qcc_users')
      .select(`
        id, 
        email, 
        full_name, 
        status, 
        is_deactivated, 
        deactivated_at,
        user_roles(id, name)
      `)
      .eq('email', 'exe@qccgh.com')
      .single()

    if (exeError) {
      console.error('[ERROR] Could not find exe@qccgh.com:', exeError.message)
    } else if (!exeUser) {
      console.warn('[WARNING] exe@qccgh.com not found in database')
    } else {
      const status = exeUser.status
      const isDeactivated = exeUser.is_deactivated
      const roleName = exeUser.user_roles?.name || 'Unknown'
      
      console.log(`✓ Email: ${exeUser.email}`)
      console.log(`✓ Name: ${exeUser.full_name}`)
      console.log(`✓ Role: ${roleName}`)
      console.log(`✓ Status: ${status}`)
      console.log(`✓ Deactivated: ${isDeactivated}`)
      
      const canLogin = status === 'active' && isDeactivated !== true
      const verdict = canLogin ? '✓ CAN LOGIN' : '✗ CANNOT LOGIN'
      console.log(`\n${verdict}\n`)
    }

    // 2. Check all inspectors
    console.log('=== Checking All Inspector Users ===')
    const { data: inspectors, error: inspError } = await supabase
      .from('qcc_users')
      .select(`
        id,
        email,
        full_name,
        status,
        is_deactivated,
        user_roles(name)
      `)
      .in('user_roles.name', ['Audit Inspector', 'Procurement Inspector', 'Security Inspector'])
      .order('user_roles.name')

    if (inspError) {
      console.error('[ERROR] Could not fetch inspectors:', inspError.message)
    } else if (!inspectors || inspectors.length === 0) {
      console.warn('[WARNING] No inspectors found')
    } else {
      console.log(`Found ${inspectors.length} inspectors:\n`)
      
      inspectors.forEach((inspector: any) => {
        const status = inspector.status
        const isDeactivated = inspector.is_deactivated
        const roleName = inspector.user_roles?.name || 'Unknown'
        const canConfirm = status === 'active' && isDeactivated !== true
        const verdict = canConfirm ? '✓' : '✗'
        
        console.log(`${verdict} ${inspector.email} (${roleName}) - Status: ${status}`)
      })
    }

    // 3. Count by status
    console.log('\n=== User Status Summary ===')
    const { data: allUsers, error: allUsersError } = await supabase
      .from('qcc_users')
      .select('status, is_deactivated')

    if (!allUsersError && allUsers) {
      const activeAndNotDeactivated = allUsers.filter(u => u.status === 'active' && u.is_deactivated !== true).length
      const inactive = allUsers.filter(u => u.status === 'inactive').length
      const deactivated = allUsers.filter(u => u.status === 'deactivated' || u.is_deactivated === true).length
      const nullStatus = allUsers.filter(u => u.status === null).length

      console.log(`Total Users: ${allUsers.length}`)
      console.log(`  ✓ Active & Not Deactivated: ${activeAndNotDeactivated}`)
      console.log(`  ✗ Inactive: ${inactive}`)
      console.log(`  ✗ Deactivated: ${deactivated}`)
      console.log(`  ⚠ NULL Status: ${nullStatus}`)
    }

    console.log('\n[✓] Verification complete!')

  } catch (error: any) {
    console.error('[ERROR] Verification failed:', error.message)
    process.exit(1)
  }
}

verifyUserAccess()
