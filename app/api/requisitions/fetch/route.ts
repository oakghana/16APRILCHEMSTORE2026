import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { buildApprovalStockSummary } from '@/utils/approval-stock-guard'

// Helper to create service-role Supabase client inside request handler
function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

function normalizeLocationType(value: unknown): 'district' | 'regional' | 'ho' {
  const locationType = String(value || '').trim().toLowerCase()

  if (locationType.includes('district') || locationType.includes('zonal') || locationType.includes('zone')) {
    return 'district'
  }
  if (locationType === 'region' || locationType.includes('regional')) {
    return 'regional'
  }
  return 'ho'
}

/**
 * Requisitions Fetch API
 * 
 * Correct workflow per spec:
 * 
 * 1. HEAD OFFICE WORKFLOW:
 *    Requester → HOD → HO Executive → HO Account Head → Central Store Keeper (issues)
 * 
 * 2. REGIONAL WORKFLOW:
 *    Requester → Regional Manager → Regional Store Keeper (issues)
 * 
 * 3. DISTRICT/ZONAL WORKFLOW:
 *    Requester → District Officer/Zonal Head → District Officer (issues)
 *    NOTE: No separate store keeper - District Officer handles approval AND issuance
 */
export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { roleName, userId, locationId, department, zoneId } = await req.json()

    if (!roleName || !userId) {
      return NextResponse.json({ error: 'Missing roleName or userId' }, { status: 400 })
    }

    let query = supabaseAdmin
      .from('chemical_requisitions')
      .select(`
        *,
        requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, department, phone, employee_id, user_roles(name)),
        location:qcc_locations!chemical_requisitions_location_id_fkey(name, type, zone_id, qcc_regions(name)),
        requisition_items(
          id, item_number, description, quantity_figures, quantity_words,
          unit_rate, amount_ghc, works_order_no, ledger_folio, stock_on_hand,
          chemical_id,
          chemical:chemicals!requisition_items_chemical_id_fkey(id, name, measurement_unit)
        )
      `)
      .order('created_at', { ascending: false })

    switch (roleName) {
      case 'District Officer':
        // District Officer sees pending requisitions at their location
        // Excludes requests they submitted themselves — a user cannot approve their own submission
        query = query
          .eq('location_id', locationId)
          .eq('status', 'pending')
          .is('district_officer_id', null)
          .neq('requested_by', userId)
        break

      case 'Zonal Officer':
      case 'Zonal Head':
        // Zonal Officer/Head sees PENDING requisitions in their zone
        // Per spec: "District Officer/Zonal Head" are interchangeable - both approve AND issue
        // Zonal Head can see pending requests from all districts in their zone
        console.log('[v0] Zonal Officer/Head fetch - looking for pending requisitions in zone:', zoneId)
        if (zoneId) {
          // Get all locations in this zone
          const { data: zoneLocations } = await supabaseAdmin
            .from('qcc_locations')
            .select('id')
            .eq('zone_id', zoneId)
          
          const locationIds = (zoneLocations || []).map((l: any) => l.id)
          
          if (locationIds.length > 0) {
            query = query
              .in('location_id', locationIds)
              .eq('status', 'pending')
              .is('zonal_officer_id', null)
              .is('district_officer_id', null)
          }
        } else {
          // Fallback: show pending requisitions awaiting zonal approval
          query = query
            .eq('status', 'pending')
            .is('zonal_officer_id', null)
            .is('district_officer_id', null)
        }
        break

      case 'Regional Manager':
        // Regional Manager sees pending requisitions from all district, zonal, and regional locations in their region.
        console.log('[v0] Regional Manager fetch - looking for pending requisitions in region, locationId:', locationId)

        const { data: rmLocation } = await supabaseAdmin
          .from('qcc_locations')
          .select('id, region_id, qcc_regions(id, name)')
          .eq('id', locationId)
          .single()

        const regionId = rmLocation?.region_id || rmLocation?.qcc_regions?.id

        const { data: regionLocations } = await supabaseAdmin
          .from('qcc_locations')
          .select('id')
          .eq('region_id', regionId)

        const regionLocationIds = (regionLocations || []).map((l: any) => l.id)
        if (!regionLocationIds.includes(locationId)) {
          regionLocationIds.push(locationId)
        }

        query = query
          .in('location_id', regionLocationIds)
          .eq('status', 'pending')
          .is('regional_manager_id', null)
          .neq('requested_by', userId)
        break

      case 'Regional Store Keeper':
        // Regional SK sees regional_approved requisitions at their location to issue.
        console.log('[v0] Regional Store Keeper fetch - looking for regional_approved requisitions at locationId:', locationId)
        query = query
          .eq('location_id', locationId)
          .eq('status', 'regional_approved')
        break

      case 'District Store Keeper':
        // Local district/zonal issuance queue after District, Zonal, or Regional approval.
        console.log('[v0] District/Zonal issuance fetch - looking for locally approved requisitions', { locationId, zoneId })
        if (zoneId) {
          const { data: zoneLocations } = await supabaseAdmin
            .from('qcc_locations')
            .select('id')
            .eq('zone_id', zoneId)

          const locationIds = (zoneLocations || []).map((l: any) => l.id)
          if (locationIds.length > 0) {
            query = query
              .in('location_id', locationIds)
              .in('status', ['district_approved', 'zonal_approved', 'regional_approved'])
          } else {
            query = query
              .eq('location_id', locationId)
              .in('status', ['district_approved', 'zonal_approved', 'regional_approved'])
          }
        } else {
          query = query
            .eq('location_id', locationId)
            .in('status', ['district_approved', 'zonal_approved', 'regional_approved'])
        }
        break

      case 'Head Office Head of Department':
        // HOD sees HO requisitions not yet HOD-approved
        // EXCLUDING HO Central Store Keeper submissions (they bypass HOD)
        // Only shows requests from HO locations (location_id = 1 typically is Head Office)
        const { data: skRole } = await supabaseAdmin
          .from('user_roles')
          .select('id')
          .eq('name', 'Head Office Central Stores Keeper')
          .single()

        // Get HO location IDs
        const { data: hoLocations } = await supabaseAdmin
          .from('qcc_locations')
          .select('id')
          .in('type', ['Head Office', 'HO', 'head_office', 'head office'])
        
        const hoLocationIds = (hoLocations || []).map((l: any) => l.id)
        // Fallback: if no HO locations found, assume location 1 is HO
        if (hoLocationIds.length === 0) {
          hoLocationIds.push(1)
        }

        query = query
          .eq('status', 'pending')
          .is('hod_id', null)
          .in('location_id', hoLocationIds)
        
        if (skRole?.id) {
          const { data: skUsers } = await supabaseAdmin
            .from('qcc_users')
            .select('id')
            .eq('role_id', skRole.id)
          const excludeIds = (skUsers || []).map((u: any) => u.id)
          if (excludeIds.length > 0) {
            query = query.not('requested_by', 'in', `(${excludeIds.join(',')})`)
          }
        }
        break

      case 'Head Office Executive':
        // HO Executive sees ONLY HO requisitions after HOD approval
        // Per spec: Requester → HOD → HO Executive → HO Accounts Head → Central SK
        // HO Executive sees hod_approved status (awaiting their approval)
        console.log('[v0] HO Executive fetch - looking for hod_approved status')
        query = query
          .is('executive_id', null)
          .eq('status', 'hod_approved')
        break

      case 'Head Office Account Head':
        // Account Head sees ho_approved requisitions awaiting their sign-off
        // Per spec: HOD → HO Executive → HO Account Head → Central SK
        // Account Head sees ho_approved (after HO Executive approval)
        console.log('[v0] Account Head fetch - looking for ho_approved status')
        query = query
          .eq('status', 'ho_approved')
          .is('account_head_id', null)
        break

      case 'Head Office Central Stores Keeper':
        // HO Central SK issues HO requisitions after Account Head approval
        // Per spec: HOD → HO Executive → HO Account Head → Central SK (issues)
        // They see account_approved status only
        console.log('[v0] Central SK fetch - looking for account_approved status')
        query = query
          .eq('status', 'account_approved')
        break

      default:
        // Any other role — show only their own submissions
        query = query.eq('requested_by', userId)
    }

    const { data, error } = await query
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    let requisitions = data || []

    if (roleName === 'Regional Manager' && requisitions.length > 0) {
      const districtRequests = requisitions.filter((req: any) => normalizeLocationType(req.location?.type || req.location_type) === 'district')
      const regionalRequests = requisitions.filter((req: any) => normalizeLocationType(req.location?.type || req.location_type) === 'regional')

      if (districtRequests.length > 0) {
        const locationIds = [...new Set(districtRequests.map((req: any) => Number(req.location_id)).filter(Boolean))]
        const chemicalIds = [...new Set(
          districtRequests.flatMap((req: any) => (req.requisition_items || []).map((item: any) => Number(item.chemical_id)).filter(Boolean))
        )]

        let stockMap = new Map<string, { current_stock: number; reserved_stock: number }>()
        if (locationIds.length > 0 && chemicalIds.length > 0) {
          const { data: stockRows } = await supabaseAdmin
            .from('chemical_stock')
            .select('location_id, chemical_id, current_stock, reserved_stock')
            .in('location_id', locationIds)
            .in('chemical_id', chemicalIds)

          for (const row of stockRows || []) {
            const key = `${row.location_id}:${row.chemical_id}`
            const existing = stockMap.get(key) || { current_stock: 0, reserved_stock: 0 }
            existing.current_stock += Number((row as any).current_stock || 0)
            existing.reserved_stock += Number((row as any).reserved_stock || 0)
            stockMap.set(key, existing)
          }
        }

        const { data: existingTransfers } = locationIds.length > 0
          ? await supabaseAdmin
              .from('stock_transfer_requests')
              .select('id, to_district_id, reason, status')
              .in('to_district_id', locationIds)
              .neq('status', 'rejected')
          : { data: [] as any[] }

        const shortageEscalations = districtRequests
          .map((req: any) => {
            const stockSummary = buildApprovalStockSummary(
              (req.requisition_items || []).map((item: any) => {
                const key = `${req.location_id}:${item.chemical_id}`
                const stockRow = stockMap.get(key)
                return {
                  chemical_id: item.chemical_id,
                  current_stock: Number(stockRow?.current_stock || 0),
                  reserved_stock: Number(stockRow?.reserved_stock || 0),
                  pending_requisitions: 0,
                  pending_transfers: 0,
                  requested_quantity: Number(item.quantity_figures || 0),
                }
              })
            )

            const requestTokens = [String(req.requisition_number || '').trim(), String(req.id || '').trim()]
              .filter(Boolean)
              .map((token) => token.toLowerCase())

            const transferStarted = (existingTransfers || []).some((transfer: any) => {
              const reason = String(transfer.reason || '').toLowerCase()
              return Number(transfer.to_district_id) === Number(req.location_id) && requestTokens.some((token) => reason.includes(token))
            })

            return {
              ...req,
              needs_inter_transfer: stockSummary.approvalBlocked,
              stock_block_reason: stockSummary.blockReason,
              transfer_started: transferStarted,
            }
          })
          .filter((req: any) => req.needs_inter_transfer && !req.transfer_started)

        requisitions = [...regionalRequests, ...shortageEscalations]
      }
    }

    return NextResponse.json({ requisitions })
  } catch (err: any) {
    console.error('[requisitions/fetch] Exception:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
