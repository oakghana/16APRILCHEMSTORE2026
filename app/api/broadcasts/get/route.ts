import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  try {
    // Service-role client to bypass RLS and get all relevant messages
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // Get user from query params or cookies
    const userId = request.nextUrl.searchParams.get("userId")
    const userEmail = request.nextUrl.searchParams.get("userEmail")

    if (!userId && !userEmail) {
      return NextResponse.json({ error: "User ID or email required" }, { status: 400 })
    }

    console.log("[v0] Fetching broadcasts for user:", userId || userEmail)

    // Get current user
    let currentUser: any = null
    if (userId) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("id, full_name, email")
        .eq("id", parseInt(userId))
        .single()
      currentUser = user
    } else if (userEmail) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("id, full_name, email")
        .eq("email", userEmail.toLowerCase())
        .single()
      currentUser = user
    }

    if (!currentUser) {
      console.log("[v0] User not found")
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    console.log("[v0] Current user found:", currentUser.id)

    // Get all broadcast_recipients entries for this user
    const { data: recipientEntries, error: recipientError } = await supabaseAdmin
      .from("broadcast_recipients")
      .select(`
        broadcast_message_id,
        is_read,
        read_at,
        broadcast_messages(
          id,
          title,
          content,
          priority,
          sender_id,
          sender_role,
          created_at,
          message_type,
          status
        )
      `)
      .eq("recipient_id", currentUser.id)
      .order("created_at", { ascending: false })

    if (recipientError) {
      console.log("[v0] Error fetching recipient entries:", recipientError)
      throw recipientError
    }

    console.log("[v0] Found", recipientEntries?.length || 0, "broadcast recipient entries")

    // Transform the data to include sender info
    let receivedBroadcasts = []
    if (recipientEntries && recipientEntries.length > 0) {
      // Get sender info for all unique broadcasts
      const broadcastIds = [...new Set(recipientEntries.map((r: any) => r.broadcast_message_id))]
      
      const { data: senders, error: senderError } = await supabaseAdmin
        .from("qcc_users")
        .select("id, full_name")
        .in("id", 
          recipientEntries
            .map((r: any) => r.broadcast_messages?.sender_id)
            .filter(Boolean)
        )

      if (!senderError) {
        receivedBroadcasts = recipientEntries
          .map((entry: any) => ({
            ...entry.broadcast_messages,
            is_read: entry.is_read,
            read_at: entry.read_at,
            recipient_id: currentUser.id,
            sender_name: senders?.find((s: any) => s.id === entry.broadcast_messages?.sender_id)?.full_name || "Unknown"
          }))
          .filter((msg: any) => msg.id) // Remove any null broadcasts
      }
    }

    // Get broadcasts sent by this user
    const { data: sentBroadcasts, error: sentError } = await supabaseAdmin
      .from("broadcast_messages")
      .select(`
        *,
        broadcast_recipients(
          id,
          is_read,
          read_at
        )
      `)
      .eq("sender_id", currentUser.id)
      .order("created_at", { ascending: false })

    if (sentError) {
      console.log("[v0] Error fetching sent broadcasts:", sentError)
      throw sentError
    }

    console.log("[v0] Found", sentBroadcasts?.length || 0, "sent broadcasts")

    // Calculate read statistics for sent broadcasts
    const sentWithStats = (sentBroadcasts || []).map((msg: any) => {
      const recipients = msg.broadcast_recipients || []
      const readCount = recipients.filter((r: any) => r.is_read).length
      const totalCount = recipients.length

      return {
        ...msg,
        read_count: readCount,
        total_recipients: totalCount,
        read_percentage: totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0
      }
    })

    console.log("[v0] Returning", receivedBroadcasts.length, "received and", sentWithStats.length, "sent broadcasts")

    return NextResponse.json({
      success: true,
      current_user: currentUser,
      received_broadcasts: receivedBroadcasts,
      sent_broadcasts: sentWithStats,
    })
  } catch (error: any) {
    console.error("[v0] Fetch broadcasts error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to fetch broadcasts" 
    }, { status: 500 })
  }
}
