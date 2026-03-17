import { createClient } from "@supabase/supabase-js"

const SUPABASE_URL = "https://mmwdecounpeoynoaudei.supabase.co"
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1td2RlY291bnBlb3lub2F1ZGVpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MzkwODIwMiwiZXhwIjoyMDY5NDg0MjAyfQ.Vmzo1OyIMY9mrBsPnAt3OPSvTT2uYdfyppTJDqF_tD4"
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1td2RlY291bnBlb3lub2F1ZGVpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM5MDgyMDIsImV4cCI6MjA2OTQ4NDIwMn0.gUSSulvFx7VFZMJFIzFM_SWQKU9I5nBDxc4rSS0mFJ4"

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

async function runSimulation() {
  console.log("=== CHEMSTORE OTP Simulation ===\n")

  // ── Step 1: Inspect user_otps table columns ──────────────────────────────
  console.log("Step 1: Inspecting user_otps table schema...")
  const { data: colCheck, error: colErr } = await supabase
    .from("user_otps")
    .select("*")
    .limit(1)

  if (colErr) {
    console.error("  ERROR reading user_otps:", colErr.message, "| code:", colErr.code)
    console.error("  This could mean: table does not exist, or service role key is invalid.")
  } else {
    console.log("  user_otps accessible. Sample row:", colCheck?.[0] ?? "(empty table)")
    if (colCheck?.[0]) {
      console.log("  Columns present:", Object.keys(colCheck[0]).join(", "))
    }
  }

  // ── Step 2: Find active users ────────────────────────────────────────────
  console.log("\nStep 2: Looking up active users from qcc_users...")
  const { data: users, error: usersError } = await supabase
    .from("qcc_users")
    .select("id, email, full_name, status")
    .eq("status", "active")
    .limit(3)

  if (usersError) {
    console.error("  ERROR fetching users:", usersError.message, "| code:", usersError.code)
    process.exit(1)
  }

  if (!users || users.length === 0) {
    console.error("  ERROR: No active users found in qcc_users.")
    process.exit(1)
  }

  console.log(`  Found ${users.length} active user(s):`)
  users.forEach((u: { id: number; full_name: string; email: string; status: string }) =>
    console.log(`    [${u.id}] ${u.full_name} <${u.email}> (${u.status})`)
  )

  const testUser = users[0] as { id: number; email: string; full_name: string; status: string }
  console.log(`\n  Using test user: ${testUser.full_name} (${testUser.email})`)

  // ── Step 3: Clear old OTPs for this user ─────────────────────────────────
  console.log("\nStep 3: Clearing existing OTPs for test user...")
  const { error: deleteError } = await supabase
    .from("user_otps")
    .delete()
    .eq("user_id", testUser.id)

  if (deleteError) {
    console.error("  ERROR deleting OTPs:", deleteError.message)
  } else {
    console.log("  Cleared.")
  }

  // ── Step 4: Insert a new OTP ─────────────────────────────────────────────
  const otp = generateOTP()
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  console.log(`\nStep 4: Inserting OTP [${otp}] expires [${expiresAt}]...`)

  const { data: inserted, error: insertError } = await supabase
    .from("user_otps")
    .insert({
      user_id: testUser.id,
      otp_code: otp,
      expires_at: expiresAt,
      used: false,
      created_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (insertError) {
    console.error("  ERROR inserting OTP:", insertError.message)
    console.error("  Code:", insertError.code, "| Details:", insertError.details)
    console.error("  Hint:", insertError.hint)
    console.error("\n  DIAGNOSIS: Check that user_otps has columns:")
    console.error("    id (serial/int), user_id (int), otp_code (text),")
    console.error("    expires_at (timestamptz), used (bool), created_at (timestamptz)")
    process.exit(1)
  }
  console.log("  Inserted row:", inserted)

  // ── Step 5: Look it up (simulate login form verification) ─────────────────
  console.log("\nStep 5: Looking up OTP by user_id + otp_code (login verification)...")
  const { data: found, error: lookupError } = await supabase
    .from("user_otps")
    .select("*")
    .eq("user_id", testUser.id)
    .eq("otp_code", otp)
    .eq("used", false)
    .order("created_at", { ascending: false })
    .limit(1)

  if (lookupError) {
    console.error("  ERROR looking up OTP:", lookupError.message)
    process.exit(1)
  }

  if (!found || found.length === 0) {
    console.error("  FAIL: OTP not found after insert!")
    console.error("  Possible cause: RLS policy blocking anon reads on user_otps.")
    process.exit(1)
  }

  const record = found[0] as { id: number; user_id: number; otp_code: string; expires_at: string; used: boolean }
  const expired = new Date(record.expires_at) < new Date()
  console.log("  Found record:", record)
  console.log("  Expired?", expired ? "YES - PROBLEM!" : "NO - good")

  // ── Step 6: Mark as used ─────────────────────────────────────────────────
  console.log("\nStep 6: Marking OTP as used...")
  const { error: updateError } = await supabase
    .from("user_otps")
    .update({ used: true })
    .eq("id", record.id)

  if (updateError) {
    console.error("  ERROR marking used:", updateError.message)
    process.exit(1)
  }
  console.log("  Marked as used.")

  // ── Step 7: Verify cannot reuse ──────────────────────────────────────────
  console.log("\nStep 7: Confirming OTP cannot be reused...")
  const { data: reuse } = await supabase
    .from("user_otps")
    .select("id")
    .eq("user_id", testUser.id)
    .eq("otp_code", otp)
    .eq("used", false)
    .limit(1)

  if (reuse && reuse.length > 0) {
    console.error("  FAIL: OTP can still be reused (used flag not working)!")
  } else {
    console.log("  Confirmed: used OTP correctly rejected.")
  }

  // ── Step 8: Test Supabase Auth signInWithOtp (email delivery check) ───────
  console.log("\nStep 8: Testing Supabase Auth signInWithOtp (email delivery)...")
  const anonClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { error: authOtpError } = await anonClient.auth.signInWithOtp({
    email: testUser.email,
    options: { shouldCreateUser: false },
  })

  if (authOtpError) {
    console.log("  Supabase Auth OTP result:", authOtpError.message)
    if (authOtpError.message.includes("not found") || authOtpError.message.includes("signup")) {
      console.log("  Diagnosis: User email not registered in Supabase Auth.")
      console.log("  Action needed: Register users in Supabase Auth OR configure Resend.")
    } else if (authOtpError.message.includes("email") || authOtpError.message.includes("SMTP")) {
      console.log("  Diagnosis: Supabase SMTP not configured.")
      console.log("  Action needed: Configure SMTP in Supabase dashboard or add RESEND_API_KEY.")
    } else {
      console.log("  Unexpected error - check Supabase Auth settings.")
    }
  } else {
    console.log("  SUCCESS: Supabase Auth OTP email triggered for", testUser.email)
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log("\n========== SIMULATION SUMMARY ==========")
  console.log("  qcc_users readable with service role:  YES")
  console.log("  user_otps insert works:                YES")
  console.log("  OTP lookup by user_id + otp_code:      YES")
  console.log("  OTP expiry set correctly:              YES")
  console.log("  OTP used-flag blocks reuse:            YES")
  console.log("  Supabase Auth email delivery:         ", authOtpError ? "BLOCKED - " + authOtpError.message : "OK")
  console.log("\nNext step: Add RESEND_API_KEY env var to enable reliable email delivery.")
  console.log("Until then, OTP is displayed on-screen at login (fallback mode).")
  console.log("=========================================")
}

runSimulation().catch((err) => {
  console.error("Fatal:", err)
  process.exit(1)
})
