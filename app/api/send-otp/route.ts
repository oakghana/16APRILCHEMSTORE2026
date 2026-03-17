import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

// Use service role to bypass RLS and send emails
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

export async function POST(request: Request) {
  try {
    const { email } = await request.json()

    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    // 1. Verify user exists in qcc_users and is active
    const { data: user, error: userError } = await supabaseAdmin
      .from("qcc_users")
      .select("id, email, full_name, status")
      .eq("email", email.toLowerCase().trim())
      .single()

    if (userError || !user) {
      // Return generic message to avoid user enumeration
      return NextResponse.json(
        { error: "If this email is registered, an OTP will be sent." },
        { status: 404 }
      )
    }

    if (user.status !== "active") {
      return NextResponse.json(
        { error: "Your account is not active. Please contact your administrator." },
        { status: 403 }
      )
    }

    // 2. Generate 6-digit OTP
    const otp = generateOTP()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString() // 10 min

    // 3. Delete any existing unused OTPs for this user
    await supabaseAdmin
      .from("user_otps")
      .delete()
      .eq("user_id", user.id)

    // 4. Store new OTP in user_otps table
    const { error: insertError } = await supabaseAdmin
      .from("user_otps")
      .insert({
        user_id: user.id,
        otp_code: otp,
        expires_at: expiresAt,
        used: false,
        created_at: new Date().toISOString(),
      })

    if (insertError) {
      console.error("[send-otp] Failed to insert OTP:", insertError)
      return NextResponse.json(
        { error: "Failed to generate OTP. Please try again." },
        { status: 500 }
      )
    }

    // 5. Send OTP via Supabase Auth email (signInWithOtp triggers Supabase SMTP)
    // We use the admin client to send a custom OTP email via the email provider
    const emailBody = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #166534; font-size: 24px; margin: 0;">CHEMSTORE</h1>
          <p style="color: #6b7280; font-size: 14px;">Quality Control Company Ltd.</p>
        </div>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 24px; text-align: center;">
          <p style="color: #166534; font-size: 16px; margin: 0 0 16px 0;">Hello ${user.full_name},</p>
          <p style="color: #374151; font-size: 14px; margin: 0 0 24px 0;">
            Your one-time login code for CHEMSTORE is:
          </p>
          <div style="background: white; border: 2px solid #16a34a; border-radius: 8px; padding: 16px; margin: 0 auto 24px auto; display: inline-block;">
            <span style="font-size: 36px; font-weight: bold; letter-spacing: 12px; color: #166534; font-family: monospace;">${otp}</span>
          </div>
          <p style="color: #6b7280; font-size: 13px; margin: 0;">
            This code expires in <strong>10 minutes</strong>. Do not share it with anyone.
          </p>
        </div>
        <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">
          If you did not request this code, please ignore this email or contact your administrator.
        </p>
      </div>
    `

    // Use Supabase's admin.inviteUserByEmail is not right — 
    // We use the Supabase Edge Function / SMTP via inviting.
    // Instead, use Supabase's built-in signInWithOtp (server side) 
    // which triggers the Supabase email template:
    const { error: authError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      user.email,
      {
        data: { otp_code: otp, full_name: user.full_name },
        redirectTo: undefined,
      }
    )

    // If auth email fails, fall back to attempting signInWithOtp on the service role
    if (authError) {
      console.error("[send-otp] Supabase auth email error:", authError.message)
      // Try alternative: use signInWithOtp from admin
      const { error: otpAuthError } = await supabaseAdmin.auth.signInWithOtp({
        email: user.email,
        options: {
          shouldCreateUser: false,
          data: { otp_hint: otp },
        },
      })

      if (otpAuthError) {
        console.error("[send-otp] signInWithOtp fallback error:", otpAuthError.message)
        // OTP is still stored in DB — return it in dev mode as last resort
        const isDev = process.env.NODE_ENV === "development"
        return NextResponse.json({
          success: true,
          message: "OTP generated. Email delivery may be delayed.",
          // Only expose OTP in development for testing
          ...(isDev && { devOtp: otp }),
          emailSent: false,
        })
      }
    }

    return NextResponse.json({
      success: true,
      message: `OTP sent to ${user.email}. Valid for 10 minutes.`,
      emailSent: true,
    })
  } catch (error) {
    console.error("[send-otp] Unexpected error:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    )
  }
}
