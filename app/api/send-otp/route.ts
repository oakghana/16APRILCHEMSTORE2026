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
        If you did not request this code, ignore this email or contact your administrator immediately.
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

    // Service-role client to bypass RLS
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // 1. Verify user exists and is active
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

    // 2. Generate OTP and store it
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
      return NextResponse.json({ error: "Failed to generate OTP. Please try again." }, { status: 500 })
    }

    // 3. Send email via Resend if API key is available
    const resendKey = process.env.RESEND_API_KEY
    let emailSent = false

    if (resendKey) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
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

        if (res.ok) {
          emailSent = true
        } else {
          const errBody = await res.text()
          console.error("[send-otp] Resend error:", res.status, errBody)
        }
      } catch (emailErr) {
        console.error("[send-otp] Resend fetch error:", emailErr)
      }
    }

    // 4. Return response — include OTP in dev or when email not sent (fallback display)
    const isDev = process.env.NODE_ENV === "development"
    return NextResponse.json({
      success: true,
      emailSent,
      message: emailSent
        ? `A 6-digit code has been sent to ${user.email}. Valid for 10 minutes.`
        : "OTP generated. No email service configured — code shown on screen.",
      // Expose OTP on screen when no email service is configured
      ...(!emailSent && { otp }),
      ...(isDev && { devOtp: otp }),
    })
  } catch (err) {
    console.error("[send-otp] Unexpected error:", err)
    return NextResponse.json({ error: "An unexpected error occurred. Please try again." }, { status: 500 })
  }
}
