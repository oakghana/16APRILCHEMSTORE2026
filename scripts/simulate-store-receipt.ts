import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("[v0] Missing Supabase credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

interface TestResult {
  test: string;
  status: "PASS" | "FAIL";
  message: string;
  data?: any;
  error?: string;
}

const results: TestResult[] = [];

function logResult(
  test: string,
  status: "PASS" | "FAIL",
  message: string,
  data?: any,
  error?: string
) {
  console.log(`[v0] [${status}] ${test}: ${message}`);
  if (error) console.error(`[v0] Error: ${error}`);
  if (data) console.log(`[v0] Data:`, data);
  results.push({ test, status, message, data, error });
}

async function runSimulation() {
  console.log("[v0] ========================================");
  console.log("[v0] Starting Store Receipt Simulation");
  console.log("[v0] ========================================\n");

  try {
    // TEST 1: Verify Head Office location exists
    console.log("[v0] TEST 1: Fetching Head Office location...");
    const { data: headOfficeLocation, error: locError } = await supabase
      .from("qcc_locations")
      .select("*")
      .eq("type", "Head Office")
      .eq("active", true)
      .limit(1)
      .single();

    if (locError || !headOfficeLocation) {
      logResult(
        "TEST 1",
        "FAIL",
        "Head Office location not found",
        null,
        locError?.message
      );
      return;
    }

    logResult(
      "TEST 1",
      "PASS",
      `Head Office location found (ID: ${headOfficeLocation.id})`,
      headOfficeLocation
    );
    const headOfficeId = headOfficeLocation.id;

    // TEST 2: Get or create test user
    console.log("\n[v0] TEST 2: Fetching test storekeeper user...");
    const { data: users, error: userError } = await supabase
      .from("users")
      .select("*")
      .eq("role_id", "storekeeper")
      .limit(1);

    if (userError || !users || users.length === 0) {
      logResult(
        "TEST 2",
        "FAIL",
        "No storekeeper user found",
        null,
        userError?.message
      );
      return;
    }

    const testUser = users[0];
    logResult("TEST 2", "PASS", `Storekeeper user found (ID: ${testUser.id})`, {
      id: testUser.id,
      email: testUser.email,
    });

    // TEST 3: Fetch chemicals for test items
    console.log("\n[v0] TEST 3: Fetching test chemicals...");
    const { data: chemicals, error: chemError } = await supabase
      .from("chemicals")
      .select("*")
      .limit(3);

    if (chemError || !chemicals || chemicals.length === 0) {
      logResult(
        "TEST 3",
        "FAIL",
        "No chemicals found in database",
        null,
        chemError?.message
      );
      return;
    }

    logResult(
      "TEST 3",
      "PASS",
      `Found ${chemicals.length} chemicals for testing`,
      chemicals.map((c) => ({ id: c.id, name: c.name }))
    );

    // TEST 4: Create test store receipt voucher
    console.log(
      "\n[v0] TEST 4: Creating store receipt voucher with location_id..."
    );

    const voucherNumber = `SRV-${Date.now()}`;
    const voucherDate = new Date().toISOString().split("T")[0];

    const { data: insertedVoucher, error: voucherError } = await supabase
      .from("store_receipt_vouchers")
      .insert({
        voucher_number: voucherNumber,
        voucher_date: voucherDate,
        from_source: "West Africa Chemicals",
        storekeeper_id: testUser.id,
        location_id: headOfficeId,
        status: "draft",
        notes: "Test receipt voucher via simulation",
        total_amount_cedis: 100000,
        total_amount_pesewas: 10000000,
      })
      .select();

    if (voucherError || !insertedVoucher || insertedVoucher.length === 0) {
      logResult(
        "TEST 4",
        "FAIL",
        "Failed to create store receipt voucher",
        null,
        voucherError?.message
      );
      return;
    }

    const voucherId = insertedVoucher[0].id;
    logResult(
      "TEST 4",
      "PASS",
      `Store receipt voucher created (ID: ${voucherId}, Number: ${voucherNumber})`,
      {
        id: voucherId,
        voucher_number: voucherNumber,
        location_id: insertedVoucher[0].location_id,
      }
    );

    // TEST 5: Insert receipt items
    console.log("\n[v0] TEST 5: Inserting receipt items...");

    const itemsToInsert = chemicals.slice(0, 2).map((chemical, index) => ({
      voucher_id: voucherId,
      ledger_folio: `FOLIO-${index + 1}`,
      quantity: 10 + index * 5,
      description: chemical.name,
      rate: 5000,
      amount_cedis: (10 + index * 5) * 5000,
      amount_pesewas: ((10 + index * 5) * 5000) * 100,
      credit_to_head: "Head",
      credit_to_item: "Item",
    }));

    const { data: insertedItems, error: itemsError } = await supabase
      .from("store_receipt_voucher_items")
      .insert(itemsToInsert)
      .select();

    if (itemsError || !insertedItems || insertedItems.length === 0) {
      logResult(
        "TEST 5",
        "FAIL",
        "Failed to insert receipt items",
        null,
        itemsError?.message
      );
      return;
    }

    logResult(
      "TEST 5",
      "PASS",
      `${insertedItems.length} receipt items inserted`,
      insertedItems.map((item) => ({ id: item.id, quantity: item.quantity }))
    );

    // TEST 6: Update chemical stock for matched chemicals
    console.log("\n[v0] TEST 6: Updating chemical stock...");

    let stockUpdateCount = 0;
    let stockUpdateErrors = [];

    for (const item of itemsToInsert) {
      try {
        // Find matching chemical by exact name
        const { data: matchedChemical, error: matchError } = await supabase
          .from("chemicals")
          .select("id")
          .eq("name", item.description)
          .limit(1)
          .single();

        if (matchError || !matchedChemical) {
          console.log(
            `[v0] Warning: Chemical "${item.description}" not found for exact match`
          );
          continue;
        }

        // Check for existing stock record
        const { data: existingStock, error: stockCheckError } = await supabase
          .from("chemical_stock")
          .select("*")
          .eq("chemical_id", matchedChemical.id)
          .eq("location_id", headOfficeId)
          .single();

        if (stockCheckError && stockCheckError.code !== "PGRST116") {
          stockUpdateErrors.push({
            chemical: item.description,
            error: stockCheckError.message,
          });
          continue;
        }

        if (existingStock) {
          // Update existing stock
          const { error: updateError } = await supabase
            .from("chemical_stock")
            .update({
              current_stock: existingStock.current_stock + item.quantity,
            })
            .eq("id", existingStock.id);

          if (updateError) {
            stockUpdateErrors.push({
              chemical: item.description,
              error: updateError.message,
            });
          } else {
            stockUpdateCount++;
            console.log(
              `[v0] Stock updated for "${item.description}": +${item.quantity} units`
            );
          }
        } else {
          // Create new stock record
          const { error: insertError } = await supabase
            .from("chemical_stock")
            .insert({
              chemical_id: matchedChemical.id,
              location_id: headOfficeId,
              current_stock: item.quantity,
              minimum_stock: 0,
              maximum_stock: 10000,
            });

          if (insertError) {
            stockUpdateErrors.push({
              chemical: item.description,
              error: insertError.message,
            });
          } else {
            stockUpdateCount++;
            console.log(
              `[v0] Stock created for "${item.description}": ${item.quantity} units`
            );
          }
        }
      } catch (error) {
        stockUpdateErrors.push({
          chemical: item.description,
          error: String(error),
        });
      }
    }

    if (stockUpdateCount > 0) {
      logResult(
        "TEST 6",
        "PASS",
        `${stockUpdateCount} chemical stock records updated/created`,
        { updated: stockUpdateCount, errors: stockUpdateErrors }
      );
    } else {
      logResult(
        "TEST 6",
        "FAIL",
        "No chemical stock records were updated",
        null,
        JSON.stringify(stockUpdateErrors)
      );
    }

    // TEST 7: Create notification
    console.log("\n[v0] TEST 7: Creating notification...");

    const { data: notification, error: notifError } = await supabase
      .from("notifications")
      .insert({
        recipient_id: testUser.id,
        notification_type_id: "receipt_saved",
        title: "Receipt Voucher Saved",
        message: `Store Receipt Voucher ${voucherNumber} has been saved and stock has been updated.`,
        severity: "INFO",
        data: {
          voucher_id: voucherId,
          voucher_number: voucherNumber,
          location_id: headOfficeId,
        },
      })
      .select();

    if (notifError || !notification || notification.length === 0) {
      logResult(
        "TEST 7",
        "FAIL",
        "Failed to create notification",
        null,
        notifError?.message
      );
    } else {
      logResult(
        "TEST 7",
        "PASS",
        `Notification created (ID: ${notification[0].id})`,
        notification[0]
      );
    }

    // TEST 8: Verify receipt data integrity
    console.log("\n[v0] TEST 8: Verifying receipt data integrity...");

    const { data: retrievedVoucher, error: retrieveError } = await supabase
      .from("store_receipt_vouchers")
      .select(
        `
        *,
        store_receipt_voucher_items (*)
      `
      )
      .eq("id", voucherId)
      .single();

    if (retrieveError || !retrievedVoucher) {
      logResult(
        "TEST 8",
        "FAIL",
        "Failed to retrieve receipt data",
        null,
        retrieveError?.message
      );
      return;
    }

    const itemCount = retrievedVoucher.store_receipt_voucher_items?.length || 0;
    const dataIntegrity =
      retrievedVoucher.location_id === headOfficeId &&
      itemCount === itemsToInsert.length;

    if (dataIntegrity) {
      logResult(
        "TEST 8",
        "PASS",
        `Receipt data integrity verified. Location: ${retrievedVoucher.location_id}, Items: ${itemCount}`,
        {
          voucher_id: voucherId,
          location_id: retrievedVoucher.location_id,
          items_count: itemCount,
          status: retrievedVoucher.status,
        }
      );
    } else {
      logResult(
        "TEST 8",
        "FAIL",
        `Data integrity check failed. Location mismatch or item count incorrect`,
        {
          expected_location: headOfficeId,
          actual_location: retrievedVoucher.location_id,
          expected_items: itemsToInsert.length,
          actual_items: itemCount,
        }
      );
    }

    // TEST 9: Test form validation scenario
    console.log("\n[v0] TEST 9: Testing form validation scenarios...");

    try {
      // Try to insert without location_id (should fail)
      const { error: validationError } = await supabase
        .from("store_receipt_vouchers")
        .insert({
          voucher_number: `SRV-INVALID-${Date.now()}`,
          voucher_date: voucherDate,
          from_source: "Test Source",
          storekeeper_id: testUser.id,
          location_id: null, // This should be required
          status: "draft",
        });

      if (validationError) {
        logResult(
          "TEST 9",
          "PASS",
          `Form validation correctly rejected null location_id`,
          null,
          validationError.message
        );
      } else {
        logResult(
          "TEST 9",
          "FAIL",
          `Form validation should have rejected null location_id but didn't`,
          null,
          "No error returned"
        );
      }
    } catch (error) {
      logResult(
        "TEST 9",
        "FAIL",
        "Unexpected error during validation test",
        null,
        String(error)
      );
    }

    // Print Summary
    console.log("\n[v0] ========================================");
    console.log("[v0] Simulation Complete - Test Summary");
    console.log("[v0] ========================================");

    const passed = results.filter((r) => r.status === "PASS").length;
    const failed = results.filter((r) => r.status === "FAIL").length;

    console.log(`[v0] Total Tests: ${results.length}`);
    console.log(`[v0] Passed: ${passed}`);
    console.log(`[v0] Failed: ${failed}`);

    results.forEach((result) => {
      console.log(
        `[v0] [${result.status}] ${result.test}: ${result.message}`
      );
    });

    console.log("[v0] ========================================\n");

    if (failed > 0) {
      console.log("[v0] ERRORS FOUND - Review details above");
      process.exit(1);
    } else {
      console.log("[v0] All tests passed! Receipt simulation successful.");
      process.exit(0);
    }
  } catch (error) {
    console.error("[v0] Fatal error during simulation:", error);
    process.exit(1);
  }
}

runSimulation();
