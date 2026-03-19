import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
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
      .select("*, user_roles(name)")
      .eq("email", user.email)
      .single()

    if (userError || !currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Get messages where user is sender or in broadcast_recipients
    const { data: messages, error: messagesError } = await supabase
      .from("broadcast_messages")
      .select(`
        *,
        qcc_users(full_name, email),
        broadcast_recipients(id, is_read, read_at)
      `)
      .or(`sender_id.eq.${currentUser.id},id.in.(SELECT broadcast_message_id FROM broadcast_recipients WHERE recipient_id = ${currentUser.id})`)
      .order("created_at", { ascending: false })

    if (messagesError) {
      throw messagesError
    }

    return NextResponse.json({
      success: true,
      messages: messages || [],
    })
  } catch (error: any) {
    console.error("Fetch broadcasts error:", error)
    return NextResponse.json({ 
      error: error?.message || "Failed to fetch broadcasts" 
    }, { status: 500 })
  }
}
