import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"
import { isAdminRole, isCentralKeeperRole, isRegionalStoreKeeperRole } from "@/lib/role-utils"

export async function POST(request: NextRequest) {
  try {
    const { restockRequestId, confirmedQuantity, confirmedByUserId } = await request.json()

    const requestId = Number(restockRequestId)
    const quantity = Number(confirmedQuantity)
    const actorId = Number(confirmedByUserId)

    if (!requestId || !quantity || !actorId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "Confirmed quantity must be greater than zero" },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const { data: actor, error: actorError } = await supabase
      .from("qcc_users")
      .select("id, status, is_deactivated, location_id, user_roles(name)")
      .eq("id", actorId)
      .maybeSingle()

    if (actorError || !actor) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const actorInactive = actor.is_deactivated === true || actor.status === "inactive" || actor.status === "deactivated"
    if (actorInactive) {
      return NextResponse.json({ error: "Account is deactivated" }, { status: 403 })
    }

    const actorRoleName = String((actor.user_roles as any)?.name || "")

    // Get the restock request details
    const { data: restockRequest, error: fetchError } = await supabase
      .from("stock_restock_requests")
      .select("*, source_location:qcc_locations!source_location_id(id, name, type), requesting_location:qcc_locations!requesting_location_id(id, name, type)")
      .eq("id", requestId)
      .single()

    if (fetchError || !restockRequest) {
      return NextResponse.json(
        { error: "Restock request not found" },
        { status: 404 }
      )
    }

    if (restockRequest.status === "completed") {
      return NextResponse.json({
        success: true,
        message: "Stock transfer was already completed",
        restockRequestId: requestId,
        alreadyCompleted: true,
      })
    }

    if (restockRequest.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved requests can be processed" },
        { status: 400 }
      )
    }

    if (quantity > Number(restockRequest.quantity_requested || 0)) {
      return NextResponse.json(
        { error: "Confirmed quantity cannot exceed requested quantity" },
        { status: 400 }
      )
    }

    const sourceLocationId = Number(restockRequest.source_location_id || 0)
    if (!sourceLocationId) {
      return NextResponse.json({ error: "Source location is not assigned" }, { status: 400 })
    }

    const isAdmin = isAdminRole(actorRoleName)
    const sourceLocationType = String((restockRequest.source_location as any)?.type || "").toLowerCase()
    const canProcessAtSource = Number(actor.location_id || 0) === sourceLocationId
    const isAuthorizedKeeper = sourceLocationType.includes("head office")
      ? isCentralKeeperRole(actorRoleName)
      : isRegionalStoreKeeperRole(actorRoleName)

    if (!isAdmin && (!canProcessAtSource || !isAuthorizedKeeper)) {
      return NextResponse.json(
        { error: "You are not authorized to complete this transfer" },
        { status: 403 }
      )
    }

    // Deduct from source location
    const { error: deductError } = await supabase.rpc("deduct_stock", {
      p_location_id: sourceLocationId,
      p_chemical_id: restockRequest.chemical_id,
      p_quantity: quantity,
      p_reason: `Restock transfer to ${restockRequest.requesting_location_id}`,
    })

    if (deductError) {
      return NextResponse.json(
        { error: `Failed to deduct stock: ${deductError.message}` },
        { status: 400 }
      )
    }

    // Add to requesting location
    const { error: addError } = await supabase.rpc("add_stock", {
      p_location_id: restockRequest.requesting_location_id,
      p_chemical_id: restockRequest.chemical_id,
      p_quantity: quantity,
      p_reason: `Restock received from source location`,
    })

    if (addError) {
      await supabase.rpc("add_stock", {
        p_location_id: sourceLocationId,
        p_chemical_id: restockRequest.chemical_id,
        p_quantity: quantity,
        p_reason: `Rollback failed restock transfer ${requestId}`,
      }).catch(() => null)

      return NextResponse.json(
        { error: `Failed to add stock: ${addError.message}` },
        { status: 400 }
      )
    }

    // Update restock request status to completed
    const { error: updateError } = await supabase
      .from("stock_restock_requests")
      .update({
        status: "completed",
        quantity_transferred: quantity,
        updated_at: new Date().toISOString(),
      })
      .eq("id", requestId)

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update restock request" },
        { status: 400 }
      )
    }

    await supabase
      .from("audit_logs")
      .insert({
        action: "RESTOCK_TRANSFER_CONFIRMED",
        table_name: "stock_restock_requests",
        record_id: requestId,
        user_id: actorId,
        description: `${actorRoleName} completed restock transfer ${requestId}`,
        new_values: {
          status: "completed",
          quantity_transferred: quantity,
          source_location_id: sourceLocationId,
          requesting_location_id: restockRequest.requesting_location_id,
        },
        created_at: new Date().toISOString(),
      })
      .catch(() => null)

    return NextResponse.json({
      success: true,
      message: "Stock transfer completed successfully",
      restockRequestId: requestId,
    })
  } catch (error: any) {
    console.error("Error processing restock transfer:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
