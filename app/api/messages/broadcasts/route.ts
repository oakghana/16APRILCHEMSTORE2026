import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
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

    // Get user details
    const { data: userData, error: userError } = await supabase
      .from("qcc_users")
      .select(
        `
        *,
        user_roles(name),
        qcc_locations(name, type, region_id)
      `
      )
      .eq("id", user.id as any)
      .single()

    if (userError) {
      return NextResponse.json(
        { error: "Failed to fetch user" },
        { status: 500 }
      )
    }

    // Get user's received broadcast messages
    const { data: broadcasts, error: broadcastError } = await supabase
      .from("broadcast_messages")
      .select(
        `
        id,
        title,
        content,
        sender_id,
        sender_role,
        priority,
        status,
        created_at,
        qcc_users!sender_id(full_name)
      `,
        { count: "exact" }
      )
      .eq("status", "sent")
      .order("created_at", { ascending: false })

    if (broadcastError) {
      return NextResponse.json(
        { error: "Failed to fetch broadcasts" },
        { status: 500 }
      )
    }

    // Get read status for each broadcast
    const { data: readReceipts } = await supabase
      .from("broadcast_recipients")
      .select("broadcast_message_id, is_read")
      .eq("recipient_id", user.id as any)

    const readMap = new Map(
      readReceipts?.map((r) => [r.broadcast_message_id, r.is_read]) || []
    )

    const broadcastsWithReadStatus = broadcasts?.map((b) => ({
      ...b,
      is_read: readMap.get(b.id) || false,
    })) || []

    return NextResponse.json({
      broadcasts: broadcastsWithReadStatus,
      user: userData,
    })
  } catch (error) {
    console.error("Error fetching broadcasts:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
