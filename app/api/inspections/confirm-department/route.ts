import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { inspectionId, userId, department, remarks } = await req.json()
    console.log('[v0] Confirmation request:', { inspectionId, userId, department, remarks })

    if (!inspectionId || !userId || !department) {
      console.log('[v0] Missing required fields')
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Verify user exists, is active, and has inspector role
    const { data: user, error: userError } = await supabaseAdmin
      .from('qcc_users')
      .select('id, email, status, is_deactivated, user_roles(name)')
      .eq('id', userId)
      .single()

    if (userError || !user) {
      console.log('[v0] User not found:', userError)
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check if user is active
    const isUserDeactivated = user.is_deactivated === true || user.status === 'inactive' || user.status === 'deactivated'
    if (isUserDeactivated) {
      console.log('[v0] User account is deactivated')
      return NextResponse.json({ error: 'Your account has been deactivated' }, { status: 403 })
    }

    if (user.status !== 'active') {
      console.log('[v0] User account is not active:', user.status)
      return NextResponse.json({ error: 'Your account is not active. Please contact the administrator.' }, { status: 403 })
    }

    // Verify user has an inspector or audit role (any department inspector role)
    const userRole = (user as any).user_roles?.name || ''
    const isInspector = userRole.includes('Inspector') || userRole.includes('Audit') || userRole.includes('Security') || userRole.includes('Procurement')
    
    if (!isInspector) {
      console.log('[v0] User does not have inspector role:', userRole)
      return NextResponse.json({ error: 'Only inspectors can confirm inspections' }, { status: 403 })
    }

    console.log('[v0] User verified - role:', userRole)

    // Normalize department names: map long form to short form
    // "Audit Inspector" → "Audit", "Procurement Inspector" → "Procurement", etc.
    // Also handle role variants like "Security Manager", "Security Role"
    const departmentMap: { [key: string]: string } = {
      'Audit Inspector': 'Audit',
      'Audit': 'Audit',
      'Procurement Inspector': 'Procurement',
      'Procurement': 'Procurement',
      'Security Inspector': 'Security',
      'Security': 'Security',
      'Security Manager': 'Security',
      'Security Role': 'Security',
      'User Department Inspector': 'User Department',
      'User Department': 'User Department',
    }

    const normalizedDepartment = departmentMap[department] || department
    console.log('[v0] Normalized department:', normalizedDepartment)

    // Check if this department already confirmed
    const { data: existing } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('id')
      .eq('inspection_id', inspectionId)
      .eq('department', normalizedDepartment)
      .maybeSingle()

    if (existing) {
      console.log('[v0] Department already confirmed')
      return NextResponse.json({ error: `${normalizedDepartment} has already confirmed this inspection` }, { status: 409 })
    }

    // Insert confirmation
    const insertData = {
      inspection_id: inspectionId,
      confirmed_by: userId,
      department: normalizedDepartment,
      remarks: remarks || `${normalizedDepartment} confirms inspection`,
      confirmed_at: new Date().toISOString(),
    }
    console.log('[v0] Inserting confirmation:', insertData)
    
    const { data: insertResult, error } = await supabaseAdmin
      .from('inspection_confirmations')
      .insert(insertData)
      .select()

    if (error) {
      console.error('[v0] Insert error:', error)
      throw error
    }
    console.log('[v0] Confirmation inserted successfully:', insertResult)

    // Check if all required departments have now confirmed
    const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
    const { data: allConfirmations } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('department')
      .eq('inspection_id', inspectionId)

    const confirmedDepts = (allConfirmations || []).map((c: any) => c.department)
    console.log('[v0] Current confirmations:', confirmedDepts, 'Required:', requiredDepts)
    const allConfirmed = requiredDepts.every(d => confirmedDepts.includes(d))

    // If all departments confirmed, mark inspection as completed
    if (allConfirmed) {
      console.log('[v0] All departments confirmed, marking inspection as completed')
      await supabaseAdmin
        .from('inspection_requests')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', inspectionId)

      // Notify HO CSK that inspection is complete and chemicals can now be issued
      const { data: hoCskRole } = await supabaseAdmin
        .from('user_roles')
        .select('id')
        .eq('name', 'Head Office Central Stores Keeper')
        .maybeSingle()

      if (hoCskRole) {
        const { data: hoCskUsers } = await supabaseAdmin
          .from('qcc_users')
          .select('id')
          .eq('role_id', hoCskRole.id)
          .eq('status', 'active')

        for (const u of hoCskUsers || []) {
          await supabaseAdmin.from('authorization_notifications').insert({
            user_id: u.id,
            type: 'inspection_completed',
            title: 'Batch Inspection Completed — Chemicals Ready for Issuance',
            description: `All inspection team departments have confirmed. Chemicals from this batch inspection are now available for staff requisition issuance.`,
            action_url: '/dashboard?tab=batch-inspection',
            read: false,
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          })
        }
      }
    }

    return NextResponse.json({ success: true, all_confirmed: allConfirmed })
  } catch (error: any) {
    console.error('[v0] Confirmation error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
