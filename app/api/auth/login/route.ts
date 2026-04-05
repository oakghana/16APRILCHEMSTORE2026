import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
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

    // Look up user with role and location
    const { data: user, error: userError } = await supabase
      .from("qcc_users")
      .select(`
        id, email, full_name, password_hash, status, is_deactivated,
        role_id, location_id, region_id, department, employee_id, zone_id,
        user_roles ( id, name, permissions ),
        qcc_locations ( id, name, type, region_id )
      `)
      .eq("email", normalizedEmail)
      .single()

    if (userError || !user) {
      console.error("[login] User lookup failed:", userError?.message, "for email:", normalizedEmail)
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Check if account is explicitly deactivated
    if (user.is_deactivated === true) {
      return NextResponse.json({ error: "Your account has been deactivated. Please contact the administrator." }, { status: 403 })
    }

    // Only block if status is explicitly 'inactive' or 'deactivated'
    // NULL status, 'active', or any other value is treated as allowed
    const blockedStatuses = ['inactive', 'deactivated', 'suspended', 'disabled']
    if (user.status && blockedStatuses.includes(user.status.toLowerCase())) {
      return NextResponse.json({ error: `Your account is ${user.status}. Please contact the administrator.` }, { status: 403 })
    }

    // Validate password
    if (!user.password_hash) {
      return NextResponse.json({ error: "No password set for this account. Please use OTP login or contact the administrator." }, { status: 401 })
    }

    // Plain text comparison (passwords are stored as plain text in this system)
    if (user.password_hash !== password) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Build session user object (strip sensitive fields)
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

    // Update last_login (fire and forget — don't block login on this)
    supabase
      .from("qcc_users")
      .update({ last_login: new Date().toISOString() })
      .eq("id", user.id)
      .then(() => {})
      .catch(() => {})

    return NextResponse.json({ user: sessionUser }, { status: 200 })
  } catch (err: any) {
    console.error("[login] Unexpected error:", err?.message)
    return NextResponse.json({ error: "An unexpected error occurred. Please try again." }, { status: 500 })
  }
}
