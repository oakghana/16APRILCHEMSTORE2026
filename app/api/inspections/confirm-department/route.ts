import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getInspectionDepartmentForRole, isInspectorRole } from '@/lib/role-utils'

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
    const { inspectionId, userId, department, remarks, confirmationStatus } = await req.json()
    console.log('[v0] Confirmation request:', { inspectionId, userId, department, confirmationStatus, remarksLength: remarks?.length })

    if (!inspectionId || !userId || !department || !confirmationStatus) {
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

    // Verify user has an inspector role
    const userRole = String((user as any).user_roles?.name || '')
    const isInspector = isInspectorRole(userRole)
    
    if (!isInspector) {
      console.log('[v0] User does not have inspector role:', userRole)
      return NextResponse.json({ error: 'Only inspectors can confirm inspections' }, { status: 403 })
    }

    console.log('[v0] User verified - role:', userRole)

    // Normalize department names
    const departmentMap: { [key: string]: string } = {
      'audit inspector': 'Audit',
      'audit': 'Audit',
      'procurement inspector': 'Procurement',
      'procurement': 'Procurement',
      'security inspector': 'Security',
      'security': 'Security',
      'security manager': 'Security',
      'security role': 'Security',
      'user department inspector': 'User Department',
      'user department': 'User Department',
    }

    const normalizedDepartment = departmentMap[String(department).trim().toLowerCase()] || String(department).trim()
    const allowedDepartment = getInspectionDepartmentForRole(userRole)

    if (!allowedDepartment || normalizedDepartment !== allowedDepartment) {
      console.log('[v0] Inspector attempted mismatched department confirmation:', { userRole, normalizedDepartment, allowedDepartment })
      return NextResponse.json({ error: `Role ${userRole} cannot confirm ${normalizedDepartment}` }, { status: 403 })
    }

    console.log('[v0] Normalized department:', normalizedDepartment)

    // Check if this department already has a confirmation or rejection
    const { data: existing } = await supabaseAdmin
      .from('inspection_confirmations')
      .select('id, confirmed_at, rejection_reason')
      .eq('inspection_id', inspectionId)
      .eq('department', normalizedDepartment)
      .maybeSingle()

    if (existing) {
      console.log('[v0] Department already has a record:', existing)
      return NextResponse.json({ 
        error: `${normalizedDepartment} has already submitted a confirmation/rejection for this inspection` 
      }, { status: 409 })
    }

    // Build insertion data based on confirmation status
    const insertData: any = {
      inspection_id: inspectionId,
      confirmed_by: userId,
      department: normalizedDepartment,
      remarks: remarks || `${normalizedDepartment} team submission`,
      confirmed_at: confirmationStatus === 'confirmed' ? new Date().toISOString() : null,
      rejection_reason: confirmationStatus === 'rejected' ? remarks : null,
      rejection_submitted_at: confirmationStatus === 'rejected' ? new Date().toISOString() : null,
    }

    console.log('[v0] Inserting confirmation record:', {
      inspection_id: insertData.inspection_id,
      department: insertData.department,
      status: confirmationStatus,
      has_remarks: !!insertData.remarks
    })
    
    const { data: insertResult, error: insertError } = await supabaseAdmin
      .from('inspection_confirmations')
      .insert(insertData)
      .select()

    if (insertError) {
      console.error('[v0] Insert error:', insertError)
      throw insertError
    }

    console.log('[v0] Confirmation record inserted successfully:', {
      id: insertResult?.[0]?.id,
      department: insertResult?.[0]?.department,
      confirmed_at: insertResult?.[0]?.confirmed_at,
      rejected: !!insertResult?.[0]?.rejection_reason
    })

    // If CONFIRMED, check if all required departments have now confirmed
    if (confirmationStatus === 'confirmed') {
      const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
      const { data: allConfirmations } = await supabaseAdmin
        .from('inspection_confirmations')
        .select('department, confirmed_at, rejection_reason')
        .eq('inspection_id', inspectionId)

      const confirmedDepts = (allConfirmations || [])
        .filter(c => c.confirmed_at && !c.rejection_reason)
        .map(c => c.department)
      
      const rejectedDepts = (allConfirmations || [])
        .filter(c => c.rejection_reason)
        .map(c => c.department)

      console.log('[v0] Current status:', { 
        confirmed: confirmedDepts, 
        rejected: rejectedDepts,
        required: requiredDepts 
      })

      // Check if all required departments confirmed
      const allConfirmed = requiredDepts.every(d => confirmedDepts.includes(d))

      // If any department rejected, mark inspection as rejected
      if (rejectedDepts.length > 0) {
        console.log('[v0] Batch rejected by:', rejectedDepts.join(', '))
        await supabaseAdmin
          .from('inspection_requests')
          .update({ status: 'rejected', updated_at: new Date().toISOString() })
          .eq('id', inspectionId)
      }
      // If all departments confirmed, mark inspection as completed
      else if (allConfirmed) {
        console.log('[v0] All departments confirmed, marking inspection as completed')
        await supabaseAdmin
          .from('inspection_requests')
          .update({ status: 'completed', updated_at: new Date().toISOString() })
          .eq('id', inspectionId)

        // ─── Mark chemicals as approved for issuance ────────────────────────
        console.log('[v0] Marking chemicals from this inspection as inspection-approved')
        const { data: batchesInInspection } = await supabaseAdmin
          .from('inspection_batches')
          .select('chemical_id')
          .eq('inspection_id', inspectionId)
          .neq('chemical_id', null)

        if (batchesInInspection && batchesInInspection.length > 0) {
          const chemicalIds = batchesInInspection.map(b => b.chemical_id)
          console.log('[v0] Found chemicals to approve:', chemicalIds)

          // Update or create records in chemical_issuance_approval_status
          for (const chemicalId of chemicalIds) {
            const { data: existing } = await supabaseAdmin
              .from('chemical_issuance_approval_status')
              .select('id')
              .eq('chemical_id', chemicalId)
              .maybeSingle()

            if (existing) {
              // Update existing record
              await supabaseAdmin
                .from('chemical_issuance_approval_status')
                .update({
                  head_office_inspection_status: 'completed',
                  can_be_issued: true,
                  inspection_completed_at: new Date().toISOString(),
                })
                .eq('chemical_id', chemicalId)
              console.log('[v0] Updated approval status for chemical:', chemicalId)
            } else {
              // Create new record (shouldn't happen but just in case)
              const { data: chemical } = await supabaseAdmin
                .from('chemicals')
                .select('name')
                .eq('id', chemicalId)
                .single()

              await supabaseAdmin
                .from('chemical_issuance_approval_status')
                .insert({
                  chemical_id: chemicalId,
                  chemical_name: chemical?.name || 'Unknown',
                  head_office_inspection_status: 'completed',
                  research_approval_status: 'pending',
                  can_be_issued: true,
                  inspection_completed_at: new Date().toISOString(),
                })
              console.log('[v0] Created approval status for chemical:', chemicalId)
            }
          }
        }

        // Notify HO CSK that inspection is complete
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
    }
    // If REJECTED, immediately mark inspection as rejected
    else if (confirmationStatus === 'rejected') {
      console.log('[v0] Batch rejected by', normalizedDepartment)
      await supabaseAdmin
        .from('inspection_requests')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('id', inspectionId)

      // Notify relevant parties of rejection
      const { data: headOfficeUsers } = await supabaseAdmin
        .from('qcc_users')
        .select('id')
        .eq('location_id', 1) // Head Office
        .eq('status', 'active')

      for (const u of headOfficeUsers || []) {
        await supabaseAdmin.from('authorization_notifications').insert({
          user_id: u.id,
          type: 'inspection_rejected',
          title: `Batch Inspection Rejected by ${normalizedDepartment}`,
          description: `${normalizedDepartment} has rejected this batch inspection. Reason: ${remarks || 'No reason provided'}`,
          action_url: `/batch-inspection/${inspectionId}`,
          read: false,
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        })
      }
    }

    return NextResponse.json({ 
      success: true,
      confirmation_status: confirmationStatus,
      message: confirmationStatus === 'confirmed' 
        ? `${normalizedDepartment} confirmation saved successfully`
        : `${normalizedDepartment} rejection saved successfully`
    })
  } catch (error: any) {
    console.error('[v0] Confirmation error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

