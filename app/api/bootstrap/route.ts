import { createClient as createBrowserClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"

function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

// Lightweight bootstrap endpoint — returns all data needed to render any
// page in a single round-trip: user profile, chemicals, locations, regions.
// Called once on app load and cached client-side for 5 minutes.
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get("userId")

    if (!userId) {
      return NextResponse.json({ error: "userId required" }, { status: 400 })
    }

    const supabase = createClient()

    // All five queries fire in parallel — single network round-trip to Supabase
    const [userRes, chemicalsRes, locationsRes, regionsRes, rolesRes] = await Promise.all([
      supabase
        .from("qcc_users")
        .select("id, email, full_name, role_id, location_id, region_id, department, employee_id, status, is_deactivated, user_roles(id, name, permissions), qcc_locations(id, name, type, region_id)")
        .eq("id", Number(userId))
        .single(),

      supabase
        .from("chemicals")
        .select("id, name, measurement_unit, active")
        .eq("active", true)
        .order("name")
        .limit(500),

      supabase
        .from("qcc_locations")
        .select("id, name, type, region_id, active")
        .eq("active", true)
        .order("name"),

      supabase
        .from("qcc_regions")
        .select("id, name")
        .order("name"),

      supabase
        .from("user_roles")
        .select("id, name, permissions"),
    ])

    return NextResponse.json({
      user: userRes.data,
      chemicals: chemicalsRes.data || [],
      locations: locationsRes.data || [],
      regions: regionsRes.data || [],
      roles: rolesRes.data || [],
      fetchedAt: Date.now(),
    })
  } catch (error) {
    console.error("[bootstrap] error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
