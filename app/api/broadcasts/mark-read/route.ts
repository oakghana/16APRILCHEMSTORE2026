import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { messageId, message_ids, recipientId, userId, userEmail } = await request.json()

    // Support both single message and batch processing
    const messageIds = message_ids || (messageId ? [messageId] : [])

    if (!messageIds || messageIds.length === 0) {
      return NextResponse.json({ error: "Message ID(s) required" }, { status: 400 })
    }

    // Determine the recipient ID
    let actualRecipientId = recipientId || userId
    if (!actualRecipientId && userEmail) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("id")
        .eq("email", userEmail.toLowerCase())
        .single()

      if (user) {
        actualRecipientId = user.id
      }
    }

    if (!actualRecipientId) {
      return NextResponse.json({ error: "Recipient ID or user identifier required" }, { status: 400 })
    }

    // Update all broadcast_recipients records in batch
    const { error } = await supabaseAdmin
      .from("broadcast_recipients")
      .update({
        is_read: true,
        read_at: new Date().toISOString()
      })
      .eq("recipient_id", actualRecipientId)
      .in("broadcast_message_id", messageIds)

    if (error) throw error

    console.log("[v0] Marked broadcasts as read:", {
      recipient_id: actualRecipientId,
      message_count: messageIds.length,
      timestamp: new Date().toISOString(),
    })

    return NextResponse.json({
      success: true,
      message: `${messageIds.length} message(s) marked as read`,
      marked_count: messageIds.length
    })
  } catch (error: any) {
    console.error("[v0] Mark read error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to mark message as read" 
    }, { status: 500 })
  }
}
