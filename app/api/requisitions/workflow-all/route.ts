import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: Request) {
  try {
    const { locationId, userId } = await req.json()

    // Fetch ALL requisitions for the workflow view (not role-filtered)
    // This allows users to see the full picture of all requisitions and their status
    const { data, error } = await supabaseAdmin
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
      .limit(100) // Limit to recent 100 for performance

    if (error) {
      console.error('[v0] Error fetching all requisitions:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Transform to include approval status info
    const transformed = (data || []).map((r: any) => ({
      ...r,
      requester_name: r.requester?.full_name || 'Unknown',
      requester_role: r.requester?.user_roles?.name || 'Unknown',
      location_name: r.location?.name || 'Unknown',
      region_name: r.location?.qcc_regions?.name || r.location?.name || 'Unknown',
      hod_approver_name: r.hod_approver?.full_name || null,
      executive_approver_name: r.executive_approver?.full_name || null,
      account_head_approver_name: r.account_head_approver?.full_name || null,
      // Determine current approval stage
      current_stage: getCurrentStage(r),
      next_approver: getNextApproverRole(r),
    }))

    console.log('[v0] workflow-all fetched:', { count: transformed.length })

    return NextResponse.json({ requisitions: transformed })
  } catch (err: any) {
    console.error('[v0] Error in workflow-all:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

function getCurrentStage(req: any): string {
  const status = (req.status || '').toLowerCase()
  if (status === 'rejected') return 'Rejected'
  if (status === 'issued') return 'Issued'
  if (status === 'approved') return 'Approved (Awaiting Issuance)'
  
  // Pending - determine which stage
  if (req.account_head_id) return 'Account Head Approved'
  if (req.executive_id) return 'Executive Approved'
  if (req.hod_id) return 'HOD Approved'
  return 'Submitted'
}

function getNextApproverRole(req: any): string | null {
  const status = (req.status || '').toLowerCase()
  if (status === 'rejected' || status === 'issued') return null
  if (status === 'approved') return 'Central Store Keeper (Issuance)'
  
  // Check department - Accounts skips HOD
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
