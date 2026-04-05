import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')
    const userDepartment = searchParams.get('department')
    const status = searchParams.get('status') || 'pending'

    if (!userId) {
      return NextResponse.json(
        { error: 'userId required' },
        { status: 400 }
      )
    }

    // For HOD approval, we look for:
    // 1. Requisitions with status = 'pending' (new submissions)
    // 2. Where the department matches the HOD's department (case-insensitive), or if no department filter - show HO requisitions
    // 3. Where hod_approval is NULL (not yet approved/rejected by HOD)
    // 4. Where the requester is NOT the HOD themselves (can't approve your own)
    
    let query = supabase
      .from('chemical_requisitions')
      .select(`
        id,
        requisition_number,
        purpose,
        created_at,
        status,
        hod_approval,
        hod_approved_at,
        hod_remarks,
        department,
        officer_name,
        officer_rank,
        requested_by,
        qcc_users!requested_by(id, full_name, department, email),
        requisition_items(
          id,
          chemical_id,
          quantity_figures,
          description,
          chemicals(id, name, measurement_unit)
        )
      `)
      .neq('requested_by', parseInt(userId)) // Exclude own requisitions
    
    // If department is provided, filter by department (case-insensitive)
    // If not, this HOD can see ALL pending HO requisitions awaiting HOD approval
    if (userDepartment && userDepartment.trim()) {
      query = query.ilike('department', userDepartment)
    }

    // Filter based on status requested
    if (status === 'pending') {
      // Show pending HOD approvals - status is 'pending' and hod_approval is null
      query = query
        .eq('status', 'pending')
        .is('hod_approval', null)
    } else if (status === 'approved') {
      // Show HOD approved requisitions
      query = query.eq('hod_approval', 'approved')
    } else if (status === 'rejected') {
      // Show HOD rejected requisitions  
      query = query.eq('hod_approval', 'rejected')
    }

    query = query.order('created_at', { ascending: false }).limit(100)

    const { data, error } = await query

    if (error) {
      console.error('[v0] HOD approvals error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      data: data || [],
      count: data?.length || 0,
      message: data?.length === 0 ? 'No pending approvals' : undefined,
    })
  } catch (err) {
    console.error('[v0] HOD approvals error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { requisitionId, userId, decision, remarks } = body

    if (!requisitionId || !userId || !decision) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Update requisition with HOD approval
    // Note: hod_approval is stored as text ('approved' or 'rejected')
    // hod_approved_at is the timestamp field (not hod_approval_date)
    const { data, error } = await supabase
      .from('chemical_requisitions')
      .update({
        hod_approval: decision === 'approve' ? 'approved' : 'rejected',
        hod_approved_at: new Date().toISOString(),
        hod_remarks: remarks || null,
        status: decision === 'approve' ? 'hod_approved' : 'rejected',
        hod_id: parseInt(userId), // Record who approved
      })
      .eq('id', requisitionId)
      .select()
      .single()
    
    if (error) {
      console.error('Error updating HOD approval:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      data,
      message: `Requisition ${decision === 'approve' ? 'approved' : 'rejected'} successfully`,
    })
  } catch (err) {
    console.error('HOD approval POST error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
