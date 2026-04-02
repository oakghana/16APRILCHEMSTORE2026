#!/usr/bin/env node

/**
 * Zone Creation Simulation Test
 * Tests creating a zone named "zone cr" with code "ZCR"
 */

const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("[v0] ERROR: Missing Supabase environment variables");
  console.error("NEXT_PUBLIC_SUPABASE_URL:", supabaseUrl ? "SET" : "MISSING");
  console.error(
    "SUPABASE_SERVICE_ROLE_KEY:",
    supabaseServiceKey ? "SET" : "MISSING"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function simulateZoneCreation() {
  console.log("[v0] Starting zone creation simulation...");
  console.log("[v0] Creating zone with name: 'zone cr', code: 'ZCR'");

  try {
    // Test 1: Check if zones table is accessible
    console.log("\n[v0] Test 1: Checking zones table accessibility...");
    const { data: existingZones, error: readError } = await supabase
      .from("zones")
      .select("id, name, code")
      .limit(5);

    if (readError) {
      console.error("[v0] ERROR reading zones:", readError);
      return;
    }
    console.log(
      "[v0] Successfully read zones table. Found",
      existingZones?.length || 0,
      "zones"
    );
    if (existingZones && existingZones.length > 0) {
      console.log(
        "[v0] Sample zones:",
        existingZones.map((z) => `${z.name} (${z.code})`).join(", ")
      );
    }

    // Test 2: Validate input
    console.log("\n[v0] Test 2: Validating input...");
    const zoneName = "zone cr";
    const zoneCode = "ZCR";

    if (!zoneName || !zoneCode) {
      console.error("[v0] ERROR: Name and code are required");
      return;
    }
    console.log("[v0] Input validation passed");

    // Test 3: Check for duplicate code
    console.log(
      "\n[v0] Test 3: Checking for duplicate zone code:",
      zoneCode
    );
    const { data: duplicateCheck, error: dupError } = await supabase
      .from("zones")
      .select("id, code")
      .eq("code", zoneCode.toUpperCase());

    if (dupError) {
      console.error("[v0] ERROR checking for duplicates:", dupError);
      return;
    }

    if (duplicateCheck && duplicateCheck.length > 0) {
      console.error(
        "[v0] ERROR: Zone with code",
        zoneCode,
        "already exists"
      );
      return;
    }
    console.log("[v0] No duplicate code found - OK to proceed");

    // Test 4: Attempt to create the zone
    console.log(
      "\n[v0] Test 4: Attempting to create zone..."
    );
    const { data: createdZone, error: createError } = await supabase
      .from("zones")
      .insert({
        name: zoneName,
        code: zoneCode.toUpperCase(),
        region_id: null, // No region assigned
        description: "Test zone created by simulation",
        active: true,
      })
      .select();

    if (createError) {
      console.error("[v0] ERROR creating zone:", createError);
      console.error("[v0] Error code:", createError.code);
      console.error("[v0] Error message:", createError.message);
      console.error("[v0] Error details:", createError.details);
      return;
    }

    console.log("[v0] SUCCESS: Zone created successfully!");
    console.log("[v0] Created zone:", createdZone);

    // Test 5: Verify the zone was created
    console.log("\n[v0] Test 5: Verifying zone creation...");
    const { data: verifyZone, error: verifyError } = await supabase
      .from("zones")
      .select("*")
      .eq("code", zoneCode.toUpperCase())
      .single();

    if (verifyError) {
      console.error("[v0] ERROR verifying zone:", verifyError);
      return;
    }

    console.log("[v0] Verification successful!");
    console.log("[v0] Verified zone data:", verifyZone);

    // Test 6: Check zone can be linked to districts
    console.log("\n[v0] Test 6: Checking zone-district relationships...");
    const { data: unassignedDistricts, error: districtError } = await supabase
      .from("qcc_locations")
      .select("id, name, zone_id")
      .eq("type", "District")
      .is("zone_id", null)
      .limit(3);

    if (districtError) {
      console.error("[v0] ERROR reading districts:", districtError);
      return;
    }

    console.log(
      "[v0] Found",
      unassignedDistricts?.length || 0,
      "unassigned districts"
    );
    if (unassignedDistricts && unassignedDistricts.length > 0) {
      console.log(
        "[v0] Sample unassigned districts:",
        unassignedDistricts.map((d) => d.name).join(", ")
      );
    }

    console.log("\n[v0] ALL TESTS PASSED!");
    console.log("[v0] Zone 'zone cr' with code 'ZCR' was successfully created");
  } catch (error) {
    console.error("[v0] FATAL ERROR:", error);
  }
}

simulateZoneCreation();
