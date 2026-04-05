import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

export async function POST(req: NextRequest) {
  try {
    const { email, otp } = await req.json()

    if (!email || !otp) {
      return NextResponse.json({ error: "Email and OTP are required" }, { status: 400 })
    }

    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        cookies: {
          getAll() { return cookieStore.getAll() },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          },
        },
      }
    )

    const normalizedEmail = email.trim().toLowerCase()

    // Look up user
    const { data: user, error: userError } = await supabase
      .from("qcc_users")
      .select(`
        id, email, full_name, status, is_deactivated,
        role_id, location_id, region_id, department, employee_id, zone_id,
        user_roles ( id, name, permissions ),
        qcc_locations ( id, name, type, region_id )
      `)
      .eq("email", normalizedEmail)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: "Email not found." }, { status: 401 })
    }

    if (user.is_deactivated === true) {
      return NextResponse.json({ error: "Account deactivated. Contact administrator." }, { status: 403 })
    }

    // Look up OTP — try both tables (user_otps and otp_codes)
    const now = new Date().toISOString()

    const { data: otpRecord } = await supabase
      .from("user_otps")
      .select("*")
      .eq("user_id", user.id)
      .eq("otp_code", otp.trim())
      .eq("used", false)
      .gt("expires_at", now)
      .order("created_at", { ascending: false })
      .limit(1)
      .single()

    if (!otpRecord) {
      // Try the legacy otp_codes table
      const { data: legacyOtp } = await supabase
        .from("otp_codes")
        .select("*")
        .eq("user_id", user.id)
        .eq("otp_code", otp.trim())
        .eq("used", false)
        .gt("expires_at", now)
        .order("created_at", { ascending: false })
        .limit(1)
        .single()

      if (!legacyOtp) {
        return NextResponse.json({ error: "Invalid or expired OTP. Please request a new one." }, { status: 401 })
      }

      // Mark legacy OTP as used
      await supabase.from("otp_codes").update({ used: true }).eq("id", legacyOtp.id)
    } else {
      // Mark OTP as used
      await supabase.from("user_otps").update({ used: true }).eq("id", otpRecord.id)
    }

    // Build session user
    const sessionUser = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      status: user.status,
      role_id: user.role_id,
      location_id: user.location_id,
      region_id: user.region_id,
      department: user.department,
      employee_id: user.employee_id,
      zone_id: user.zone_id,
      user_roles: user.user_roles,
      qcc_locations: user.qcc_locations,
    }

    // Update last_login (fire and forget)
    supabase
      .from("qcc_users")
      .update({ last_login: new Date().toISOString() })
      .eq("id", user.id)
      .then(() => {})
      .catch(() => {})

    return NextResponse.json({ user: sessionUser }, { status: 200 })
  } catch (err: any) {
    console.error("[otp-verify] Unexpected error:", err?.message)
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 })
  }
}
