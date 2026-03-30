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
        ho_storekeeper_confirmed_at
      `)
      .order('created_at', { ascending: false })
      .limit(20)

    if (error) throw error

    // For pending inspections, resolve the HO Storekeeper's name and contact
    const enriched = await Promise.all((data || []).map(async (inspection: any) => {
      if (inspection.status === 'pending') {
        // Find the HO Central Stores Keeper role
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
                name: hoCsk.full_name,
                phone: hoCsk.phone,
                email: hoCsk.email,
                role: 'Head Office Central Stores Keeper',
              },
            }
          }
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
