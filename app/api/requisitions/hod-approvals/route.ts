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

    if (!userId || !userDepartment) {
      return NextResponse.json(
        { error: 'userId and department required' },
        { status: 400 }
      )
    }

    // Build query for requisitions awaiting HOD approval from their department
    let query = supabase
      .from('chemical_requisitions')
      .select(`
        id,
        requisition_number,
        purpose,
        created_at,
        status,
        hod_approval,
        hod_approval_date,
        hod_remarks,
        department,
        requester_name,
        requester_rank,
        qcc_users!requester_id(full_name, id),
        requisition_items(
          id,
          chemical_id,
          quantity_figures,
          unit_type,
          chemicals(id, name, measurement_unit)
        )
      `)
      .eq('department', userDepartment)
      .is('hod_approval', null)  // Only show pending HOD approvals

    if (status === 'approved') {
      query = query
        .not('hod_approval', 'is', null)
        .eq('hod_approval', true)
    } else if (status === 'rejected') {
      query = query
        .not('hod_approval', 'is', null)
        .eq('hod_approval', false)
    }

    query = query.order('created_at', { ascending: false }).limit(100)

    const { data, error, count } = await query

    if (error) {
      console.error('Error fetching HOD approvals:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      data: data || [],
      count: count || 0,
      message: data?.length === 0 ? 'No pending approvals' : undefined,
    })
  } catch (err) {
    console.error('HOD approvals error:', err)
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
    const { data, error } = await supabase
      .from('chemical_requisitions')
      .update({
        hod_approval: decision === 'approve',
        hod_approval_date: new Date().toISOString(),
        hod_remarks: remarks || null,
        status: decision === 'approve' ? 'awaiting_executive_approval' : 'rejected',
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
