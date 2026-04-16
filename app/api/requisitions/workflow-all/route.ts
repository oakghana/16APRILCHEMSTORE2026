import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: Request) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { locationId, userId } = await req.json()

    // Fetch requisitions filtered by user's location (shows only their location's requisitions)
    let query = supabaseAdmin
      .from('chemical_requisitions')
      .select(`
        *,
        requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, department, phone, employee_id, user_roles(name)),
        location:qcc_locations!chemical_requisitions_location_id_fkey(name, type, qcc_regions(name)),
        requisition_items(
          id, item_number, description, quantity_figures, quantity_words,
          unit_rate, amount_ghc, works_order_no, ledger_folio, stock_on_hand,
          chemical:chemicals!requisition_items_chemical_id_fkey(name, measurement_unit)
        ),
        hod_approver:qcc_users!chemical_requisitions_hod_id_fkey(full_name),
        executive_approver:qcc_users!chemical_requisitions_executive_id_fkey(full_name),
        account_head_approver:qcc_users!chemical_requisitions_account_head_id_fkey(full_name)
      `)
      .order('created_at', { ascending: false })
      .limit(100)

    // Filter by location for non-HO users
    // Head Office (location_id = 1) can see all requisitions; others see only their location
    if (locationId && locationId !== 1) {
      query = query.eq('location_id', locationId)
    }

    const { data, error } = await query

    if (error) {
      console.error('[v0] Error fetching requisitions:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Transform to include approval status info
    const transformed = (data || []).map((r: any) => ({
      ...r,
      requester_name: r.requester?.full_name || 'Unknown',
      requester_role: r.requester?.user_roles?.name || 'Unknown',
      location_name: r.location?.name || 'Unknown',
      location_type: r.location?.type || r.location_type || '',
      region_name: r.location?.qcc_regions?.name || r.location?.name || 'Unknown',
      hod_approver_name: r.hod_approver?.full_name || null,
      executive_approver_name: r.executive_approver?.full_name || null,
      account_head_approver_name: r.account_head_approver?.full_name || null,
      // Determine current approval stage
      current_stage: getCurrentStage(r),
      next_approver: getNextApproverRole(r),
    }))

    return NextResponse.json({ requisitions: transformed })
  } catch (err: any) {
    console.error('[v0] Error in workflow-all:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

function normalizeLocationType(req: any): 'district' | 'regional' | 'ho' {
  const role = String(req.requester?.user_roles?.name || req.requester_role || '').toLowerCase()
  const locType = String(req.location?.type || req.location_type || '').toLowerCase().trim()

  if (role.includes('district') || role.includes('zonal') || locType.includes('district') || locType.includes('zonal') || locType.includes('zone')) {
    return 'district'
  }

  if (role.includes('regional') || locType === 'region' || locType === 'regional' || locType.includes('region')) {
    return 'regional'
  }

  return 'ho'
}

function isDistrictRequisition(req: any): boolean {
  return normalizeLocationType(req) === 'district'
}

function isRegionalRequisition(req: any): boolean {
  return normalizeLocationType(req) === 'regional'
}

function getCurrentStage(req: any): string {
  const status = String(req.status || '').toLowerCase()
  if (status === 'rejected') return 'Rejected'

  if (isDistrictRequisition(req)) {
    if (status === 'issued' || status === 'inactive') return 'Issued by District/Zonal Officer'
    if (['district_approved', 'zonal_approved', 'regional_approved'].includes(status) || req.district_officer_id || req.zonal_officer_id || req.regional_manager_id) {
      return 'Approved — Awaiting District/Zonal Issuance'
    }
    return 'Submitted — Awaiting District/Zonal/Regional Approval'
  }

  if (isRegionalRequisition(req)) {
    if (status === 'inactive') return 'Staff Receipt Confirmed'
    if (status === 'issued' || req.regional_store_keeper_id) return 'Issued by Regional Store Keeper — Awaiting Staff Confirmation'
    if (status === 'regional_approved' || req.regional_manager_id) return 'Regional Manager Approved — Awaiting Store Issuance'
    return 'Submitted — Awaiting Regional Manager'
  }

  if (status === 'issued' || status === 'inactive') return 'Issued by Central Store Keeper'
  if (status === 'account_approved' || req.account_head_id) return 'Account Head Approved — Awaiting Issuance'
  if (status === 'ho_approved' || req.executive_id) return 'HO Executive Approved — Awaiting Account Head'
  if (status === 'hod_approved' || req.hod_id) return 'HOD Approved — Awaiting HO Executive'
  return 'Submitted — Awaiting HOD'
}

function getNextApproverRole(req: any): string | null {
  const status = String(req.status || '').toLowerCase()
  if (status === 'rejected' || status === 'inactive') return null

  if (isDistrictRequisition(req)) {
    if (status === 'pending') return 'District Officer / Zonal Officer / Regional Manager'
    if (['district_approved', 'zonal_approved', 'regional_approved'].includes(status)) {
      return 'District Officer / Zonal Head (Issuance)'
    }
    return null
  }

  if (isRegionalRequisition(req)) {
    if (!req.regional_manager_id && status === 'pending') return 'Regional Manager'
    if (status === 'regional_approved') return 'Regional Store Keeper (Issuance)'
    if (status === 'issued') return 'Requesting Staff (Confirmation)'
    return null
  }

  if (status === 'pending' && !req.hod_id) return 'HO Head of Department'
  if (status === 'hod_approved' && !req.executive_id) return 'HO Executive'
  if (status === 'ho_approved' && !req.account_head_id) return 'HO Account Head'
  if (status === 'account_approved') return 'Central Store Keeper (Issuance)'
  return null
}
