import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  try {
    // Use service-role key to bypass RLS — all HO roles must see all inspection requests
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data, error } = await supabaseAdmin
      .from('inspection_requests')
      .select(`
        id,
        request_number,
        status,
        created_at,
        scheduled_date,
        notes,
        initiated_by,
        location_id,
        ho_storekeeper_id,
        ho_storekeeper_present,
        ho_storekeeper_confirmed_at,
        inspection_batches (
          id,
          batch_number,
          expected_quantity,
          chemical_id,
          location_id,
          is_locked,
          chemicals (
            name,
            measurement_unit
          )
        )
      `)
      .neq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) throw error

    // Resolve next_actor for each inspection based on its actual state
    const enriched = await Promise.all((data || []).map(async (inspection: any) => {
      if (inspection.status === 'pending') {
        // If NOT yet initiated (initiated_by is null), HO CSK needs to start it
        if (!inspection.initiated_by) {
          const { data: roleData } = await supabaseAdmin
            .from('user_roles')
            .select('id')
            .eq('name', 'Head Office Central Stores Keeper')
            .maybeSingle()

          if (roleData) {
            const { data: hoCsk } = await supabaseAdmin
              .from('qcc_users')
              .select('id, full_name, phone, email')
              .eq('role_id', roleData.id)
              .eq('status', 'active')
              .maybeSingle()

            if (hoCsk) {
              return {
                ...inspection,
                next_actor: {
                  id: hoCsk.id,
                  name: hoCsk.full_name,
                  phone: hoCsk.phone,
                  email: hoCsk.email,
                  role: 'Head Office Central Stores Keeper',
                },
              }
            }
          }
          return inspection
        }

        // Initiated but not yet confirmed by HO CSK — HO CSK must mark themselves present
        if (inspection.initiated_by && !inspection.ho_storekeeper_present) {
          // Next step: the inspection team departments must confirm their presence
          // Find the inspection confirmations already submitted
          const { data: confirmations } = await supabaseAdmin
            .from('inspection_confirmations')
            .select('department, confirmed_by')
            .eq('inspection_id', inspection.id)

          const confirmedDepts = (confirmations || []).map((c: any) => c.department)
          const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
          const pendingDepts = requiredDepts.filter(d => !confirmedDepts.includes(d))

          if (pendingDepts.length > 0) {
            return {
              ...inspection,
              next_actor: {
                name: `Inspection Team (${pendingDepts.join(', ')})`,
                role: 'Inspection Team',
                departments_pending: pendingDepts,
              },
              confirmed_departments: confirmedDepts,
            }
          }

          // All depts confirmed — HO CSK needs to finalise
          return {
            ...inspection,
            next_actor: {
              role: 'Head Office Central Stores Keeper',
              name: 'HO Central Stores Keeper',
              action: 'finalise',
            },
            confirmed_departments: confirmedDepts,
          }
        }

        // HO CSK confirmed present — now inspection team must confirm
        const { data: confirmations } = await supabaseAdmin
          .from('inspection_confirmations')
          .select('department, confirmed_by')
          .eq('inspection_id', inspection.id)

        const confirmedDepts = (confirmations || []).map((c: any) => c.department)
        const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
        const pendingDepts = requiredDepts.filter(d => !confirmedDepts.includes(d))

        return {
          ...inspection,
          next_actor: pendingDepts.length > 0
            ? {
                name: `Inspection Team (${pendingDepts.join(', ')})`,
                role: 'Inspection Team',
                departments_pending: pendingDepts,
              }
            : {
                role: 'Head Office Central Stores Keeper',
                name: 'HO Central Stores Keeper',
                action: 'complete',
              },
          confirmed_departments: confirmedDepts,
        }
      }
      return inspection
    }))

    return NextResponse.json(enriched)
  } catch (error: any) {
    console.error('[inspections/list] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

    if (error) throw error

    // Resolve next_actor for each inspection based on its actual state
    const enriched = await Promise.all((data || []).map(async (inspection: any) => {
      if (inspection.status === 'pending') {
        // If NOT yet initiated (initiated_by is null), HO CSK needs to start it
        if (!inspection.initiated_by) {
          const { data: roleData } = await supabaseAdmin
            .from('user_roles')
            .select('id')
            .eq('name', 'Head Office Central Stores Keeper')
            .maybeSingle()

          if (roleData) {
            const { data: hoCsk } = await supabaseAdmin
              .from('qcc_users')
              .select('id, full_name, phone, email')
              .eq('role_id', roleData.id)
              .eq('status', 'active')
              .maybeSingle()

            if (hoCsk) {
              return {
                ...inspection,
                next_actor: {
                  id: hoCsk.id,
                  name: hoCsk.full_name,
                  phone: hoCsk.phone,
                  email: hoCsk.email,
                  role: 'Head Office Central Stores Keeper',
                },
              }
            }
          }
          return inspection
        }

        // Initiated but not yet confirmed by HO CSK — HO CSK must mark themselves present
        if (inspection.initiated_by && !inspection.ho_storekeeper_present) {
          // Next step: the inspection team departments must confirm their presence
          // Find the inspection confirmations already submitted
          const { data: confirmations } = await supabaseAdmin
            .from('inspection_confirmations')
            .select('department, confirmed_by')
            .eq('inspection_id', inspection.id)

          const confirmedDepts = (confirmations || []).map((c: any) => c.department)
          const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
          const pendingDepts = requiredDepts.filter(d => !confirmedDepts.includes(d))

          if (pendingDepts.length > 0) {
            return {
              ...inspection,
              next_actor: {
                name: `Inspection Team (${pendingDepts.join(', ')})`,
                role: 'Inspection Team',
                departments_pending: pendingDepts,
              },
              confirmed_departments: confirmedDepts,
            }
          }

          // All depts confirmed — HO CSK needs to finalise
          return {
            ...inspection,
            next_actor: {
              role: 'Head Office Central Stores Keeper',
              name: 'HO Central Stores Keeper',
              action: 'finalise',
            },
            confirmed_departments: confirmedDepts,
          }
        }

        // HO CSK confirmed present — now inspection team must confirm
        const { data: confirmations } = await supabaseAdmin
          .from('inspection_confirmations')
          .select('department, confirmed_by')
          .eq('inspection_id', inspection.id)

        const confirmedDepts = (confirmations || []).map((c: any) => c.department)
        const requiredDepts = ['Audit', 'Procurement', 'Security', 'User Department']
        const pendingDepts = requiredDepts.filter(d => !confirmedDepts.includes(d))

        return {
          ...inspection,
          next_actor: pendingDepts.length > 0
            ? {
                name: `Inspection Team (${pendingDepts.join(', ')})`,
                role: 'Inspection Team',
                departments_pending: pendingDepts,
              }
            : {
                role: 'Head Office Central Stores Keeper',
                name: 'HO Central Stores Keeper',
                action: 'complete',
              },
          confirmed_departments: confirmedDepts,
        }
      }
      return inspection
    }))

    return NextResponse.json(enriched)
  } catch (error: any) {
    console.error('[inspections/list] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
