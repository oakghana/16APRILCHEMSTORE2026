import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

interface BroadcastPayload {
  title: string
  content: string
  priority: "low" | "medium" | "high" | "urgent"
  broadcast_type: "role" | "location" | "hierarchy"
  target_role?: string
  target_location_ids?: number[]
  target_region_ids?: number[]
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get user details to verify role
    const { data: currentUser, error: userError } = await supabase
      .from("qcc_users")
      .select("*, user_roles(name)")
      .eq("email", user.email)
      .single()

    if (userError || !currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Check permissions - only admin, regional, and district store keepers can broadcast
    const roleName = currentUser.user_roles?.name?.toLowerCase() || ""
    const canBroadcast = 
      roleName === "admin" ||
      roleName.includes("regional store keeper") ||
      roleName.includes("district store keeper")

    if (!canBroadcast) {
      return NextResponse.json({ 
        error: "You don't have permission to send broadcast messages" 
      }, { status: 403 })
    }

    const payload: BroadcastPayload = await request.json()

    // Validate required fields
    if (!payload.title || !payload.content || !payload.broadcast_type) {
      return NextResponse.json({ 
        error: "Missing required fields: title, content, broadcast_type" 
      }, { status: 400 })
    }

    // Create broadcast message
    const { data: broadcast, error: broadcastError } = await supabase
      .from("broadcast_messages")
      .insert({
        sender_id: currentUser.id,
        sender_role: currentUser.user_roles?.name,
        message_type: `broadcast_${payload.broadcast_type}`,
        title: payload.title,
        content: payload.content,
        priority: payload.priority || "medium",
        broadcast_scope: {
          target_role: payload.target_role,
          location_ids: payload.target_location_ids,
          region_ids: payload.target_region_ids,
        },
        status: "sent",
      })
      .select()
      .single()

    if (broadcastError || !broadcast) {
      throw broadcastError
    }

    // Get recipient list based on broadcast type
    let recipientIds: number[] = []

    if (payload.broadcast_type === "role") {
      // Send to all users with specific role
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .eq("status", "active")

      if (!recipientError && recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "location") {
      // Send to users in specific locations
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .in("location_id", payload.target_location_ids || [])
        .eq("status", "active")

      if (!recipientError && recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "hierarchy") {
      // Send to users in specific regions
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .in("region_id", payload.target_region_ids || [])
        .eq("status", "active")

      if (!recipientError && recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    }

    // Create broadcast_recipients entries
    if (recipientIds.length > 0) {
      const recipientEntries = recipientIds.map((recipientId) => ({
        broadcast_message_id: broadcast.id,
        recipient_id: recipientId,
        is_read: false,
      }))

      const { error: recipientInsertError } = await supabase
        .from("broadcast_recipients")
        .insert(recipientEntries)

      if (recipientInsertError) {
        throw recipientInsertError
      }
    }

    return NextResponse.json({
      success: true,
      message: "Broadcast sent successfully",
      broadcast_id: broadcast.id,
      recipient_count: recipientIds.length,
    })
  } catch (error: any) {
    console.error("Broadcast error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to send broadcast" 
    }, { status: 500 })
  }
}
