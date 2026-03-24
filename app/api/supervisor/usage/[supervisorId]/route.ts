import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

// Get pending usage reviews for supervisor
export async function GET(request: Request, { params }: { params: { supervisorId: string } }) {
  try {
    const supervisorId = parseInt(params.supervisorId)

    if (!supervisorId || isNaN(supervisorId)) {
      return NextResponse.json({ error: "Invalid supervisor ID" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Get usage logs where the allocation's supervisor is this user and status is pending
    const { data: pendingUsage, error } = await supabaseAdmin
      .from("chemical_usage_log")
      .select(
        `
        *,
        allocation:chemical_allocations_research(supervisor_id, staff_id),
        chemical:chemicals(name, measurement_unit),
        staff:qcc_users(full_name, email)
      `
      )
      .eq("status", "pending_approval")
      .order("logged_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching pending usage:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Filter to only show usage from allocations where the logged-in user is supervisor
    const filteredUsage = (pendingUsage || []).filter(
      (usage: any) => usage.allocation?.supervisor_id === supervisorId
    )

    return NextResponse.json({
      success: true,
      data: filteredUsage,
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// Approve or reject usage
export async function POST(request: Request, { params }: { params: { usageId: string } }) {
  try {
    const usageId = parseInt(params.usageId)
    const body = await request.json()
    const { action, notes } = body

    if (!usageId || isNaN(usageId) || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const status = action === "approve" ? "approved" : "rejected"

    const { data: result, error } = await supabaseAdmin
      .from("chemical_usage_log")
      .update({
        status,
        approval_notes: notes,
        approved_at: action === "approve" ? new Date().toISOString() : null,
      })
      .eq("id", usageId)
      .select()

    if (error) {
      console.error("[v0] Error updating usage log:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: result?.[0],
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
