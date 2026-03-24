import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

// Get pending allocations for supervisor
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

    // Get allocations where this user is the supervisor and status is pending
    const { data: pendingAllocations, error } = await supabaseAdmin
      .from("chemical_allocations_research")
      .select(
        `
        *,
        chemicals(name, description, measurement_unit, safety_notes),
        staff:qcc_users(full_name, email),
        supervisor:qcc_users(full_name, email)
      `
      )
      .eq("supervisor_id", supervisorId)
      .eq("status", "pending_approval")
      .neq("is_deactivated", true)
      .order("allocated_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching pending allocations:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: pendingAllocations || [],
    })
  } catch (error) {
    console.error("[v0] API Error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// Approve or reject allocation
export async function POST(request: Request, { params }: { params: { allocationId: string } }) {
  try {
    const allocationId = parseInt(params.allocationId)
    const body = await request.json()
    const { action, notes } = body

    if (!allocationId || isNaN(allocationId) || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const status = action === "approve" ? "approved" : "rejected"

    const { data: result, error } = await supabaseAdmin
      .from("chemical_allocations_research")
      .update({
        status,
        approval_notes: notes,
        approved_at: action === "approve" ? new Date().toISOString() : null,
      })
      .eq("id", allocationId)
      .select()

    if (error) {
      console.error("[v0] Error updating allocation:", error)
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
