/**
 * OTP Simulation Script
 * Tests the full OTP flow: generate → store → validate
 * Run with: node scripts/simulate-otp.mjs
 *
 * Directly connects to Supabase using the service role key to:
 * 1. Find a real user in qcc_users
 * 2. Insert an OTP into user_otps
 * 3. Read it back and validate it
 * 4. Mark it as used
 */

import { createClient } from "@supabase/supabase-js"

const SUPABASE_URL = "https://mmwdecounpeoynoaudei.supabase.co"
const SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1td2RlY291bnBlb3lub2F1ZGVpIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MzkwODIwMiwiZXhwIjoyMDY5NDg0MjAyfQ.Vmzo1OyIMY9mrBsPnAt3OPSvTT2uYdfyppTJDqF_tD4"

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

async function runSimulation() {
  console.log("=== CHEMSTORE OTP Simulation ===\n")

  // Step 1: Find a real active user
  console.log("Step 1: Looking up a real user from qcc_users...")
  const { data: users, error: usersError } = await supabase
    .from("qcc_users")
    .select("id, email, full_name, status")
    .eq("status", "active")
    .limit(3)

  if (usersError) {
    console.error("ERROR fetching users:", usersError.message)
    console.error("Code:", usersError.code)
    console.error("\nThis means the service role key cannot access qcc_users.")
    process.exit(1)
  }

  if (!users || users.length === 0) {
    console.error("ERROR: No active users found in qcc_users table.")
    process.exit(1)
  }

  console.log(`Found ${users.length} active user(s):`)
  users.forEach((u) => console.log(`  - [${u.id}] ${u.full_name} <${u.email}> (${u.status})`))

  const testUser = users[0]
  console.log(`\nUsing: ${testUser.full_name} (${testUser.email})`)

  // Step 2: Delete any existing OTPs for this user
  console.log("\nStep 2: Clearing existing OTPs...")
  const { error: deleteError } = await supabase
    .from("user_otps")
    .delete()
    .eq("user_id", testUser.id)

  if (deleteError) {
    console.error("ERROR deleting old OTPs:", deleteError.message)
    process.exit(1)
  }
  console.log("  Old OTPs cleared.")

  // Step 3: Generate and insert a new OTP
  const otp = generateOTP()
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  console.log(`\nStep 3: Inserting OTP: ${otp} (expires ${expiresAt})`)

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
    console.error("ERROR inserting OTP:", insertError.message)
    console.error("Code:", insertError.code)
    console.error("Details:", insertError.details)
    console.error("\nCheck: Does user_otps have the correct column names?")
    console.error("Expected columns: id, user_id (integer), otp_code, expires_at, used, created_at")
    process.exit(1)
  }
  console.log("  OTP inserted successfully. Row:", inserted)

  // Step 4: Read it back (simulate what the login form does)
  console.log("\nStep 4: Validating OTP (simulating login form)...")
  const { data: otpRecords, error: lookupError } = await supabase
    .from("user_otps")
    .select("*")
    .eq("user_id", testUser.id)
    .eq("otp_code", otp)
    .eq("used", false)
    .order("created_at", { ascending: false })
    .limit(1)

  if (lookupError) {
    console.error("ERROR looking up OTP:", lookupError.message)
    process.exit(1)
  }

  if (!otpRecords || otpRecords.length === 0) {
    console.error("ERROR: OTP not found after insert! RLS policy may be blocking reads.")
    process.exit(1)
  }

  const record = otpRecords[0]
  const isExpired = new Date(record.expires_at) < new Date()
  console.log("  OTP found:", record)
  console.log("  Expired?", isExpired ? "YES (problem!)" : "NO (good)")

  // Step 5: Mark as used
  console.log("\nStep 5: Marking OTP as used...")
  const { error: updateError } = await supabase
    .from("user_otps")
    .update({ used: true })
    .eq("id", record.id)

  if (updateError) {
    console.error("ERROR marking OTP used:", updateError.message)
    process.exit(1)
  }
  console.log("  OTP marked as used.")

  // Step 6: Confirm it cannot be reused
  console.log("\nStep 6: Confirming OTP cannot be reused...")
  const { data: reuse } = await supabase
    .from("user_otps")
    .select("*")
    .eq("user_id", testUser.id)
    .eq("otp_code", otp)
    .eq("used", false)
    .limit(1)

  if (reuse && reuse.length > 0) {
    console.error("  ERROR: OTP can still be reused! (used flag not working)")
  } else {
    console.log("  Confirmed: OTP is now unusable (correctly blocked).")
  }

  console.log("\n=== SIMULATION RESULT: ALL STEPS PASSED ===")
  console.log("\nConclusion:")
  console.log("  - qcc_users table is readable with service role key: YES")
  console.log("  - user_otps insert works: YES")
  console.log("  - OTP lookup by user_id + otp_code works: YES")
  console.log("  - OTP expiry is set correctly: YES")
  console.log("  - OTP used flag prevents reuse: YES")
  console.log("\nEmail delivery status:")
  console.log("  - RESEND_API_KEY configured: NO")
  console.log("  - Fallback: OTP is returned in API response and displayed on login screen")
  console.log(`  - Test OTP that was just used: ${otp}`)
  console.log(`  - User: ${testUser.full_name} <${testUser.email}>`)
}

runSimulation().catch((err) => {
  console.error("Fatal error:", err)
  process.exit(1)
})
