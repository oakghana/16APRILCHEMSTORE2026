import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ messageId: string }> }
) {
  try {
    const { messageId } = await params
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

    // Get broadcast message details
    const { data: broadcast, error: broadcastError } = await supabase
      .from("broadcast_messages")
      .select(
        `
        *,
        qcc_users!sender_id(full_name, email)
      `
      )
      .eq("id", messageId)
      .single()

    if (broadcastError) {
      return NextResponse.json(
        { error: "Message not found" },
        { status: 404 }
      )
    }

    // Get read receipts (only if sender or recipient)
    const { data: recipients, error: recipientError } = await supabase
      .from("broadcast_recipients")
      .select(
        `
        recipient_id,
        is_read,
        read_at,
        qcc_users!recipient_id(full_name, email)
      `
      )
      .eq("broadcast_message_id", messageId)

    if (recipientError) {
      return NextResponse.json(
        { error: "Failed to fetch read receipts" },
        { status: 500 }
      )
    }

    // Calculate statistics
    const totalRecipients = recipients?.length || 0
    const readCount = recipients?.filter((r) => r.is_read).length || 0
    const readPercentage = totalRecipients > 0 ? (readCount / totalRecipients) * 100 : 0

    return NextResponse.json({
      broadcast,
      statistics: {
        totalRecipients,
        readCount,
        unreadCount: totalRecipients - readCount,
        readPercentage: Math.round(readPercentage),
      },
      recipients: recipients || [],
    })
  } catch (error) {
    console.error("Error fetching broadcast stats:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
