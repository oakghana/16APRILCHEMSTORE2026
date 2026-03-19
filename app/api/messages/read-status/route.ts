import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const { broadcastId, isRead } = await req.json()

    if (!broadcastId) {
      return NextResponse.json(
        { error: "broadcastId is required" },
        { status: 400 }
      )
    }

    // Update read status
    const { error: updateError } = await supabase
      .from("broadcast_recipients")
      .update({
        is_read: isRead,
        read_at: isRead ? new Date().toISOString() : null,
      })
      .eq("broadcast_message_id", broadcastId)
      .eq("recipient_id", user.id as any)

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update read status" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: "Read status updated",
    })
  } catch (error) {
    console.error("Error updating read status:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
