import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"

interface BroadcastPayload {
  title: string
  content: string
  priority: "low" | "medium" | "high" | "urgent"
  broadcast_type: "role" | "location" | "hierarchy"
  target_role?: string
  target_location_ids?: number[]
  target_region_ids?: number[]
  sender_id?: number
  sender_email?: string
}

export async function POST(request: NextRequest) {
  try {
    // Service-role client — bypasses RLS on all tables
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const payload: BroadcastPayload = await request.json()

    console.log("[v0] Broadcast payload received:", payload)

    // Validate required fields
    if (!payload.title || !payload.content || !payload.broadcast_type) {
      return NextResponse.json({ 
        error: "Missing required fields: title, content, broadcast_type" 
      }, { status: 400 })
    }

    // Get current user - either by ID or email
    let currentUser: any = null
    
    if (payload.sender_id) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("*, user_roles(name)")
        .eq("id", payload.sender_id)
        .single()
      currentUser = user
    } else if (payload.sender_email) {
      const { data: user } = await supabaseAdmin
        .from("qcc_users")
        .select("*, user_roles(name)")
        .eq("email", payload.sender_email.toLowerCase())
        .single()
      currentUser = user
    }

    if (!currentUser) {
      console.log("[v0] User not found")
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    console.log("[v0] Current user found:", currentUser.full_name, currentUser.user_roles?.name)

    // Check permissions
    const roleName = currentUser.user_roles?.name?.toLowerCase() || ""
    const canBroadcast = 
      roleName === "admin" ||
      roleName.includes("regional store keeper") ||
      roleName.includes("district store keeper") ||
      roleName.includes("head office central stores keeper")

    console.log("[v0] Role name:", roleName, "Can broadcast:", canBroadcast)

    if (!canBroadcast) {
      return NextResponse.json({ 
        error: "You don't have permission to send broadcast messages" 
      }, { status: 403 })
    }

    // Create broadcast message
    const { data: broadcast, error: broadcastError } = await supabaseAdmin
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
      console.log("[v0] Broadcast insert error:", broadcastError)
      throw broadcastError
    }

    console.log("[v0] Broadcast created:", broadcast.id)

    // Get recipient list based on broadcast type
    let recipientIds: number[] = []

    if (payload.broadcast_type === "role") {
      const { data: recipients, error: recipientError } = await supabaseAdmin
        .from("qcc_users")
        .select("id")
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "location" && payload.target_location_ids && payload.target_location_ids.length > 0) {
      const { data: recipients, error: recipientError } = await supabaseAdmin
        .from("qcc_users")
        .select("id")
        .in("location_id", payload.target_location_ids)
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching location recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "hierarchy" && payload.target_region_ids && payload.target_region_ids.length > 0) {
      const { data: recipients, error: recipientError } = await supabaseAdmin
        .from("qcc_users")
        .select("id")
        .in("region_id", payload.target_region_ids)
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching region recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    }

    console.log("[v0] Found", recipientIds.length, "recipients")

    // Create broadcast_recipients entries
    if (recipientIds.length > 0) {
      const recipientEntries = recipientIds.map((recipientId) => ({
        broadcast_message_id: broadcast.id,
        recipient_id: recipientId,
        is_read: false,
      }))

      const { error: recipientInsertError } = await supabaseAdmin
        .from("broadcast_recipients")
        .insert(recipientEntries)

      if (recipientInsertError) {
        console.log("[v0] Error inserting recipients:", recipientInsertError)
        throw recipientInsertError
      }
    }

    console.log("[v0] Broadcast sent successfully")

    return NextResponse.json({
      success: true,
      message: "Broadcast sent successfully",
      broadcast_id: broadcast.id,
      recipient_count: recipientIds.length,
    })
  } catch (error: any) {
    console.error("[v0] Broadcast error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to send broadcast" 
    }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      console.log("[v0] Auth error or no user:", authError)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("[v0] User authenticated:", user.email)

    // Get user details to verify role
    const { data: currentUser, error: userError } = await supabase
      .from("qcc_users")
      .select("*, user_roles(name)")
      .eq("email", user.email)
      .single()

    if (userError) {
      console.log("[v0] User lookup error:", userError)
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    if (!currentUser) {
      console.log("[v0] No current user found")
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    console.log("[v0] Current user found:", currentUser.full_name, currentUser.user_roles?.name)

    // Check permissions - only admin, regional, and district store keepers can broadcast
    const roleName = currentUser.user_roles?.name?.toLowerCase() || ""
    const canBroadcast = 
      roleName === "admin" ||
      roleName.includes("regional store keeper") ||
      roleName.includes("district store keeper") ||
      roleName.includes("head office central stores keeper")

    console.log("[v0] Role name:", roleName, "Can broadcast:", canBroadcast)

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
      console.log("[v0] Broadcast insert error:", broadcastError)
      throw broadcastError
    }

    console.log("[v0] Broadcast created:", broadcast.id)

    // Get recipient list based on broadcast type
    let recipientIds: number[] = []

    if (payload.broadcast_type === "role") {
      // Send to all active users except sender
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "location" && payload.target_location_ids && payload.target_location_ids.length > 0) {
      // Send to users in specific locations
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .in("location_id", payload.target_location_ids)
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching location recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    } else if (payload.broadcast_type === "hierarchy" && payload.target_region_ids && payload.target_region_ids.length > 0) {
      // Send to users in specific regions
      const { data: recipients, error: recipientError } = await supabase
        .from("qcc_users")
        .select("id")
        .in("region_id", payload.target_region_ids)
        .eq("status", "active")

      if (recipientError) {
        console.log("[v0] Error fetching region recipients:", recipientError)
      } else if (recipients) {
        recipientIds = recipients
          .filter((u: any) => u.id !== currentUser.id)
          .map((u: any) => u.id)
      }
    }

    console.log("[v0] Found", recipientIds.length, "recipients")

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
        console.log("[v0] Error inserting recipients:", recipientInsertError)
        throw recipientInsertError
      }
    }

    console.log("[v0] Broadcast sent successfully")

    return NextResponse.json({
      success: true,
      message: "Broadcast sent successfully",
      broadcast_id: broadcast.id,
      recipient_count: recipientIds.length,
    })
  } catch (error: any) {
    console.error("[v0] Broadcast error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to send broadcast" 
    }, { status: 500 })
  }
}
