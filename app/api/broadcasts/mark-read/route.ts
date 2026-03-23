import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { messageId, recipientId, userId, userEmail } = await request.json()

    if (!messageId) {
      return NextResponse.json({ error: "Message ID required" }, { status: 400 })
    }

    // Determine the recipient ID
    let actualRecipientId = recipientId
    if (!actualRecipientId && (userId || userEmail)) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("id")
        .eq(userId ? "id" : "email", userId || userEmail?.toLowerCase())
        .single()

      if (user) {
        actualRecipientId = user.id
      }
    }

    if (!actualRecipientId) {
      return NextResponse.json({ error: "Recipient ID required" }, { status: 400 })
    }

    console.log("[v0] Marking message as read:", { messageId, recipientId: actualRecipientId })

    // Update the broadcast_recipients record
    const { data, error } = await supabaseAdmin
      .from("broadcast_recipients")
      .update({
        is_read: true,
        read_at: new Date().toISOString()
      })
      .eq("broadcast_message_id", messageId)
      .eq("recipient_id", actualRecipientId)
      .select()
      .single()

    if (error) {
      console.log("[v0] Error marking message as read:", error)
      throw error
    }

    console.log("[v0] Message marked as read successfully")

    return NextResponse.json({
      success: true,
      message: "Message marked as read",
      data: data
    })
  } catch (error: any) {
    console.error("[v0] Mark read error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to mark message as read" 
    }, { status: 500 })
  }
}
