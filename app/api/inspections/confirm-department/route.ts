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

    const applyInspectionOutcome = async (outcome: 'completed' | 'rejected') => {
      const now = new Date().toISOString()

      // Update the parent inspection request status.
      await supabaseAdmin
        .from('inspection_requests')
        .update({ status: outcome, updated_at: now })
        .eq('id', inspectionId)

      // Sync all batches linked to this inspection so batch-dependent modules stay consistent.
      const { data: batchesInInspection } = await supabaseAdmin
        .from('inspection_batches')
        .select('id, chemical_id, batch_number')
        .eq('inspection_id', inspectionId)

      await supabaseAdmin
        .from('inspection_batches')
        .update(
          outcome === 'completed'
            ? {
                is_locked: false,
                inspection_status: 'completed',
                unlocked_at: now,
              }
            : {
                is_locked: true,
                inspection_status: 'rejected',
              }
        )
        .eq('inspection_id', inspectionId)

      // Keep research preparation-rate workflow aligned with inspection outcome.
      await supabaseAdmin
        .from('preparation_rates')
        .update({ status: outcome === 'completed' ? 'completed' : 'rejected', updated_at: now })
        .eq('inspection_id', inspectionId)

      const batchNumbers = (batchesInInspection || [])
        .map((b: any) => String(b.batch_number || '').trim())
        .filter((b: string) => b.length > 0)

      // Keep receipt-level inspection status in sync for receipt/issuance/analytics modules.
      if (batchNumbers.length > 0) {
        const { error: receiptStatusError } = await supabaseAdmin
          .from('chemical_receipts')
          .update({ inspection_status: outcome === 'completed' ? 'approved' : 'rejected' })
          .in('batch_number', batchNumbers)

        // Some environments do not yet have chemical_receipts.inspection_status.
        if (receiptStatusError && (receiptStatusError as any).code !== '42703') {
          throw receiptStatusError
        }
      }

      // Sync chemical-level issuance gate used by issuance modules.
      const chemicalIds = Array.from(
        new Set(
          (batchesInInspection || [])
            .map((b: any) => Number(b.chemical_id))
            .filter((id: number) => Number.isFinite(id) && id > 0)
        )
      )

      for (const chemicalId of chemicalIds) {
        const { data: existing } = await supabaseAdmin
          .from('chemical_issuance_approval_status')
          .select('id')
          .eq('chemical_id', chemicalId)
          .maybeSingle()

        const approvalPayload = {
          head_office_inspection_status: outcome,
          can_be_issued: outcome === 'completed',
          inspection_completed_at: outcome === 'completed' ? now : null,
        }

        if (existing) {
          await supabaseAdmin
            .from('chemical_issuance_approval_status')
            .update(approvalPayload)
            .eq('chemical_id', chemicalId)
        } else {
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
              research_approval_status: 'pending',
              ...approvalPayload,
            })
        }
      }
    }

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
        await applyInspectionOutcome('rejected')
      }
      // If all departments confirmed, mark inspection as completed
      else if (allConfirmed) {
        console.log('[v0] All departments confirmed, marking inspection as completed')
        await applyInspectionOutcome('completed')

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
      await applyInspectionOutcome('rejected')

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

