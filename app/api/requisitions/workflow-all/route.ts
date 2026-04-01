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

function isDistrictRequisition(req: any): boolean {
  const role = (req.requester?.user_roles?.name || '').toLowerCase()
  const locType = (req.location?.type || req.location_type || '').toLowerCase().trim()
  return (
    role.includes('district') ||
    locType === 'district' ||
    locType.includes('district')
  )
}

function isRegionalRequisition(req: any): boolean {
  const role = (req.requester?.user_roles?.name || '').toLowerCase()
  const locType = (req.location?.type || req.location_type || '').toLowerCase().trim()
  return (
    !isDistrictRequisition(req) && (
      role.includes('regional') ||
      locType === 'region' ||
      locType === 'regional' ||
      locType.includes('region')
    )
  )
}

function getCurrentStage(req: any): string {
  const status = (req.status || '').toLowerCase()
  if (status === 'rejected') return 'Rejected'
  if (status === 'inactive') return 'Issued'
  if (status === 'approved') return 'Approved — Awaiting Issuance'

  // District workflow stages
  if (isDistrictRequisition(req)) {
    if (req.district_store_keeper_id) return 'District Storekeeper Approved'
    if (req.district_officer_id) return 'District Officer Approved'
    return 'Submitted — Awaiting District Officer'
  }

  // Regional workflow stages
  if (isRegionalRequisition(req)) {
    if (req.regional_store_keeper_id) return 'Regional Storekeeper Approved'
    if (req.regional_manager_id) return 'Regional Manager Approved'
    return 'Submitted — Awaiting Regional Manager'
  }

  // HO workflow stages
  if (req.account_head_id) return 'Account Head Approved'
  if (req.executive_id) return 'Executive Approved'
  if (req.hod_id) return 'HOD Approved'
  return 'Submitted — Awaiting Approval'
}

function getNextApproverRole(req: any): string | null {
  const status = (req.status || '').toLowerCase()
  if (status === 'rejected' || status === 'inactive') return null

  if (status === 'approved') {
    if (isDistrictRequisition(req)) return 'District Store Keeper (Issuance)'
    if (isRegionalRequisition(req)) return 'Regional Store Keeper (Issuance)'
    return 'Central Store Keeper (Issuance)'
  }

  // District workflow: District Officer → District SK → done
  if (isDistrictRequisition(req)) {
    if (!req.district_officer_id) return 'District Officer'
    if (!req.district_store_keeper_id) return 'District Store Keeper'
    return null
  }

  // Regional workflow: Regional Manager → Regional SK → done
  if (isRegionalRequisition(req)) {
    if (!req.regional_manager_id) return 'Regional Manager'
    if (!req.regional_store_keeper_id) return 'Regional Store Keeper'
    return null
  }

  // HO workflow: HOD → Executive → Account Head → Central SK
  const dept = (req.department || '').toLowerCase()
  const reqRole = req.requester?.user_roles?.name || ''
  const isAccountsOrSK = dept === 'accounts' || dept === 'finance' || reqRole === 'Head Office Central Stores Keeper'

  if (!req.hod_id && !req.executive_id) {
    return isAccountsOrSK ? 'HO Executive' : 'HO Head of Department'
  }
  if (req.hod_id && !req.executive_id) return 'HO Executive'
  if (req.executive_id && !req.account_head_id) return 'HO Account Head'
  if (req.account_head_id) return 'Central Store Keeper'
  return null
}
