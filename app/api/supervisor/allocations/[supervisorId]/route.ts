import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

async function getSupervisorProfile(supabaseAdmin: any, supervisorId: number) {
  const { data, error } = await supabaseAdmin
    .from("qcc_users")
    .select("id, status, is_deactivated")
    .eq("id", supervisorId)
    .maybeSingle()

  return { data, error }
}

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

    const { data: supervisor, error: supervisorError } = await getSupervisorProfile(supabaseAdmin, supervisorId)
    if (supervisorError || !supervisor) {
      return NextResponse.json({ error: "Supervisor not found" }, { status: 404 })
    }

    const supervisorInactive = supervisor.is_deactivated === true || supervisor.status === "inactive" || supervisor.status === "deactivated"
    if (supervisorInactive) {
      return NextResponse.json({ error: "Supervisor account is deactivated" }, { status: 403 })
    }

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
export async function POST(request: Request, { params }: { params: { supervisorId: string } }) {
  try {
    const supervisorId = parseInt(params.supervisorId)
    const body = await request.json()
    const { allocationId, action, notes } = body

    const parsedAllocationId = parseInt(String(allocationId))

    if (!supervisorId || isNaN(supervisorId) || !parsedAllocationId || isNaN(parsedAllocationId) || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: supervisor, error: supervisorError } = await getSupervisorProfile(supabaseAdmin, supervisorId)
    if (supervisorError || !supervisor) {
      return NextResponse.json({ error: "Supervisor not found" }, { status: 404 })
    }

    const supervisorInactive = supervisor.is_deactivated === true || supervisor.status === "inactive" || supervisor.status === "deactivated"
    if (supervisorInactive) {
      return NextResponse.json({ error: "Supervisor account is deactivated" }, { status: 403 })
    }

    const { data: allocation, error: allocationError } = await supabaseAdmin
      .from("chemical_allocations_research")
      .select("id, supervisor_id, status")
      .eq("id", parsedAllocationId)
      .maybeSingle()

    if (allocationError || !allocation) {
      return NextResponse.json({ error: "Allocation not found" }, { status: 404 })
    }

    if (Number(allocation.supervisor_id || 0) !== supervisorId) {
      return NextResponse.json({ error: "You cannot manage this allocation" }, { status: 403 })
    }

    if (allocation.status !== "pending_approval") {
      return NextResponse.json({ error: "Only pending allocations can be processed" }, { status: 400 })
    }

    const status = action === "approve" ? "approved" : "rejected"

    const { data: result, error } = await supabaseAdmin
      .from("chemical_allocations_research")
      .update({
        status,
        approval_notes: notes,
        approved_at: action === "approve" ? new Date().toISOString() : null,
      })
      .eq("id", parsedAllocationId)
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
