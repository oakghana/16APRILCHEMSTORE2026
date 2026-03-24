import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export async function GET(request: Request, { params }: { params: { staffId: string } }) {
  try {
    const staffId = parseInt(params.staffId)

    if (!staffId || isNaN(staffId)) {
      return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: allocations, error } = await supabaseAdmin
      .from("chemical_allocations_research")
      .select(
        `
        *,
        chemicals(name, description, measurement_unit, safety_notes),
        qcc_users(full_name, email)
      `
      )
      .eq("staff_id", staffId)
      .neq("is_deactivated", true)
      .order("allocated_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching allocations:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: allocations || [],
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
