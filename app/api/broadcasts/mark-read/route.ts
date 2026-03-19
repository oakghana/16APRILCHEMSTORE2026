import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get user details
    const { data: currentUser, error: userError } = await supabase
      .from("qcc_users")
      .select("id")
      .eq("email", user.email)
      .single()

    if (userError || !currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const { broadcast_id } = await request.json()

    if (!broadcast_id) {
      return NextResponse.json({ 
        error: "Missing required field: broadcast_id" 
      }, { status: 400 })
    }

    // Mark as read for current user
    const { error: updateError } = await supabase
      .from("broadcast_recipients")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq("broadcast_message_id", broadcast_id)
      .eq("recipient_id", currentUser.id)

    if (updateError) {
      throw updateError
    }

    return NextResponse.json({
      success: true,
      message: "Marked as read",
    })
  } catch (error: any) {
    console.error("Mark read error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to mark as read" 
    }, { status: 500 })
  }
}
