import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { allocation_id, staff_id, quantity_used, purpose, experiment_name, date_used, notes } = body

    if (!allocation_id || !staff_id || !quantity_used || !purpose || !date_used) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: usageLog, error } = await supabaseAdmin
      .from("chemical_usage_log")
      .insert([
        {
          allocation_id,
          staff_id,
          quantity_used,
          purpose,
          experiment_name,
          date_used,
          notes,
          logged_at: new Date().toISOString(),
          status: "pending_approval",
        },
      ])
      .select()

    if (error) {
      console.error("[v0] Error logging usage:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: usageLog?.[0],
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

export async function GET(request: Request, { params }: { params: { allocationId: string } }) {
  try {
    const allocationId = parseInt(params.allocationId)

    if (!allocationId || isNaN(allocationId)) {
      return NextResponse.json({ error: "Invalid allocation ID" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: usageHistory, error } = await supabaseAdmin
      .from("chemical_usage_log")
      .select(
        `
        *,
        qcc_users(full_name, email)
      `
      )
      .eq("allocation_id", allocationId)
      .order("date_used", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching usage history:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: usageHistory || [],
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
