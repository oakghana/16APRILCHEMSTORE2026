import { createClient } from "@/utils/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const { restockRequestId, confirmedQuantity } = await request.json()

    if (!restockRequestId || !confirmedQuantity) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    // Get the restock request details
    const { data: restockRequest, error: fetchError } = await supabase
      .from("stock_restock_requests")
      .select("*")
      .eq("id", restockRequestId)
      .single()

    if (fetchError || !restockRequest) {
      return NextResponse.json(
        { error: "Restock request not found" },
        { status: 404 }
      )
    }

    if (restockRequest.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved requests can be processed" },
        { status: 400 }
      )
    }

    // Deduct from source location
    const { error: deductError } = await supabase.rpc("deduct_stock", {
      p_location_id: restockRequest.source_location_id,
      p_chemical_id: restockRequest.chemical_id,
      p_quantity: confirmedQuantity,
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
      p_quantity: confirmedQuantity,
      p_reason: `Restock received from source location`,
    })

    if (addError) {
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
        quantity_transferred: confirmedQuantity,
        updated_at: new Date().toISOString(),
      })
      .eq("id", restockRequestId)

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update restock request" },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: "Stock transfer completed successfully",
      restockRequestId,
    })
  } catch (error: any) {
    console.error("Error processing restock transfer:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
