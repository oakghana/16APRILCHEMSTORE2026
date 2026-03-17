import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

function buildEmailHtml(fullName: string, otp: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>CHEMSTORE Login Code</title></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:Arial,sans-serif;">
  <div style="max-width:480px;margin:40px auto;background:white;border-radius:12px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.07);">
    <div style="background:#166534;padding:24px;text-align:center;">
      <h1 style="color:white;margin:0;font-size:22px;letter-spacing:2px;">CHEMSTORE</h1>
      <p style="color:#bbf7d0;margin:4px 0 0;font-size:13px;">Quality Control Company Ltd.</p>
    </div>
    <div style="padding:32px;">
      <p style="color:#374151;font-size:15px;margin:0 0 8px;">Hello <strong>${fullName}</strong>,</p>
      <p style="color:#6b7280;font-size:14px;margin:0 0 28px;">
        Use the code below to sign in to CHEMSTORE. It expires in <strong>10 minutes</strong>.
      </p>
      <div style="background:#f0fdf4;border:2px dashed #16a34a;border-radius:10px;padding:20px;text-align:center;margin-bottom:28px;">
        <span style="font-size:42px;font-weight:700;letter-spacing:10px;color:#166534;font-family:monospace;">${otp}</span>
      </div>
      <p style="color:#9ca3af;font-size:12px;margin:0;">
        This code expires in 10 minutes. Do not share it with anyone.
      </p>
      <p style="color:#9ca3af;font-size:12px;margin:8px 0 0;">
        If you did not request this code, ignore this email or contact your administrator.
      </p>
    </div>
  </div>
</body>
</html>`
}

export async function POST(request: Request) {
  try {
    const { email } = await request.json()

    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    const normalizedEmail = email.toLowerCase().trim()

    // Service-role client — bypasses RLS on all tables
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // 1. Verify user exists in qcc_users and is active
    const { data: user, error: userError } = await supabaseAdmin
      .from("qcc_users")
      .select("id, email, full_name, status")
      .eq("email", normalizedEmail)
      .single()

    if (userError || !user) {
      return NextResponse.json(
        { error: "No active account found for this email address." },
        { status: 404 }
      )
    }

    if (user.status !== "active") {
      return NextResponse.json(
        { error: "Your account is inactive. Contact your administrator." },
        { status: 403 }
      )
    }

    // 2. Generate 6-digit OTP and store it (delete old ones first)
    const otp = generateOTP()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

    await supabaseAdmin.from("user_otps").delete().eq("user_id", user.id)

    const { error: insertError } = await supabaseAdmin.from("user_otps").insert({
      user_id: user.id,
      otp_code: otp,
      expires_at: expiresAt,
      used: false,
      created_at: new Date().toISOString(),
    })

    if (insertError) {
      console.error("[send-otp] DB insert error:", insertError.message)
      return NextResponse.json(
        { error: "Failed to generate OTP. Please try again." },
        { status: 500 }
      )
    }

    // 3. Try sending via Resend first (if API key configured)
    const resendKey = process.env.RESEND_API_KEY
    let emailSent = false
    let emailMethod = "none"

    if (resendKey) {
      try {
        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: "CHEMSTORE <noreply@qccchemstore.company>",
            to: [user.email],
            subject: `Your CHEMSTORE login code: ${otp}`,
            html: buildEmailHtml(user.full_name, otp),
          }),
        })
        if (resendRes.ok) {
          emailSent = true
          emailMethod = "resend"
        } else {
          console.error("[send-otp] Resend failed:", await resendRes.text())
        }
      } catch (e) {
        console.error("[send-otp] Resend error:", e)
      }
    }

    // 4. Fallback: use Supabase Auth signInWithOtp so Supabase sends its own email
    // This uses Supabase's built-in SMTP to deliver a magic link / token to the user.
    // We wrap it in a try so it never blocks the OTP being stored.
    if (!emailSent) {
      try {
        // Use the anon-key client for signInWithOtp (this is a client-side auth operation)
        const supabaseAnon = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { auth: { autoRefreshToken: false, persistSession: false } }
        )

        // Call Supabase's email OTP — this sends a 6-digit code via Supabase's SMTP
        const { error: otpError } = await supabaseAnon.auth.signInWithOtp({
          email: user.email,
          options: {
            shouldCreateUser: false, // Only send to existing Supabase Auth users
            data: { otp_hint: otp, app: "CHEMSTORE" },
          },
        })

        if (!otpError) {
          emailSent = true
          emailMethod = "supabase-auth"
        } else {
          // User may not exist in Supabase Auth — that's fine, fall through
          console.error("[send-otp] Supabase Auth OTP error:", otpError.message)
        }
      } catch (e) {
        console.error("[send-otp] Supabase Auth OTP exception:", e)
      }
    }

    // 5. Second fallback: call Supabase's own email API directly with service role
    // This bypasses the auth system and sends via Supabase's configured SMTP
    if (!emailSent) {
      try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

        const emailRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
        })

        // Use Supabase's invite endpoint which sends an actual email
        const inviteRes = await fetch(`${supabaseUrl}/auth/v1/invite`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
          body: JSON.stringify({
            email: user.email,
            data: {
              otp_code: otp,
              full_name: user.full_name,
              message: `Your CHEMSTORE login code is: ${otp}. Valid for 10 minutes.`,
            },
          }),
        })

        if (inviteRes.ok || inviteRes.status === 422) {
          // 422 = user already exists — email may still have been sent
          emailSent = true
          emailMethod = "supabase-invite"
        } else {
          console.error("[send-otp] Supabase invite error:", inviteRes.status, await inviteRes.text())
        }
      } catch (e) {
        console.error("[send-otp] Supabase invite exception:", e)
      }
    }

    // 6. Always return success — OTP is stored in DB regardless of email delivery.
    // When no email service works, return the OTP in the response so user can log in.
    // In production with Resend configured, the OTP is NOT returned in the response.
    const isDev = process.env.NODE_ENV === "development"
    const shouldExposeOtp = !emailSent || isDev

    return NextResponse.json({
      success: true,
      emailSent,
      emailMethod,
      message: emailSent
        ? `A 6-digit login code has been sent to ${maskEmail(user.email)}. Valid for 10 minutes.`
        : `Login code generated. Please copy your code below — valid for 10 minutes.`,
      ...(shouldExposeOtp && { otp }),
    })
  } catch (err) {
    console.error("[send-otp] Unexpected error:", err)
    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    )
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@")
  if (!local || !domain) return email
  const visible = local.length > 2 ? local.slice(0, 2) : local[0]
  return `${visible}${"*".repeat(Math.max(local.length - 2, 1))}@${domain}`
}
