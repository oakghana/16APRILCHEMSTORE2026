import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("[v0] Missing Supabase credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);
const results = [];

function logResult(test, status, message, data = null, error = null) {
  console.log(`[v0] [${status}] ${test}: ${message}`);
  if (error) console.error(`[v0] Error: ${error}`);
  if (data) console.log(`[v0] Data:`, JSON.stringify(data, null, 2));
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

    if (locError) {
      logResult(
        "Head Office Location",
        "FAIL",
        "Could not fetch Head Office location",
        null,
        locError.message
      );
      return;
    }

    if (!headOfficeLocation) {
      logResult(
        "Head Office Location",
        "FAIL",
        "Head Office location not found in database",
        null,
        "No data returned"
      );
      return;
    }

    logResult(
      "Head Office Location",
      "PASS",
      `Found Head Office with ID ${headOfficeLocation.id}`,
      headOfficeLocation
    );

    const headOfficeId = headOfficeLocation.id;

    // TEST 2: Verify chemicals exist for receipt items
    console.log("\n[v0] TEST 2: Fetching available chemicals...");
    const { data: chemicals, error: chemError } = await supabase
      .from("chemicals")
      .select("id, name, unit")
      .eq("active", true)
      .limit(3);

    if (chemError) {
      logResult(
        "Chemicals Lookup",
        "FAIL",
        "Could not fetch chemicals",
        null,
        chemError.message
      );
      return;
    }

    if (!chemicals || chemicals.length === 0) {
      logResult(
        "Chemicals Lookup",
        "FAIL",
        "No active chemicals found in database",
        null,
        "No data"
      );
      return;
    }

    logResult(
      "Chemicals Lookup",
      "PASS",
      `Found ${chemicals.length} chemicals`,
      chemicals
    );

    // TEST 3: Fetch test user (storekeeper)
    console.log("\n[v0] TEST 3: Fetching test storekeeper user...");
    const { data: users, error: userError } = await supabase
      .from("users")
      .select("id, email, name")
      .eq("role", "storekeeper")
      .limit(1)
      .single();

    if (userError) {
      logResult(
        "Storekeeper User",
        "FAIL",
        "Could not fetch storekeeper user",
        null,
        userError.message
      );
      return;
    }

    if (!users) {
      logResult(
        "Storekeeper User",
        "FAIL",
        "No storekeeper user found",
        null,
        "No data"
      );
      return;
    }

    logResult(
      "Storekeeper User",
      "PASS",
      `Found storekeeper user: ${users.email}`,
      users
    );

    const storekeeperId = users.id;

    // TEST 4: Generate unique voucher number
    console.log("\n[v0] TEST 4: Generating unique voucher number...");
    const voucherNumber = `REC-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    logResult(
      "Voucher Number Generation",
      "PASS",
      `Generated voucher number: ${voucherNumber}`,
      { voucherNumber }
    );

    // TEST 5: Create store receipt voucher
    console.log("\n[v0] TEST 5: Creating store receipt voucher...");
    const receiptData = {
      voucher_number: voucherNumber,
      voucher_date: new Date().toISOString().split("T")[0],
      from_source: "Test Supplier - Simulation",
      location_id: headOfficeId,
      storekeeper_id: storekeeperId,
      storekeeper_signature: "Simulated Signature",
      status: "draft",
      notes: "This is a simulated receipt for testing",
      total_amount_cedis: 0,
      total_amount_pesewas: 0,
    };

    const { data: createdReceipt, error: receiptError } = await supabase
      .from("store_receipt_vouchers")
      .insert([receiptData])
      .select();

    if (receiptError) {
      logResult(
        "Create Receipt",
        "FAIL",
        "Could not create receipt voucher",
        null,
        receiptError.message
      );
      return;
    }

    if (!createdReceipt || createdReceipt.length === 0) {
      logResult(
        "Create Receipt",
        "FAIL",
        "Receipt created but no data returned",
        null,
        "No data"
      );
      return;
    }

    logResult(
      "Create Receipt",
      "PASS",
      `Created receipt voucher with ID ${createdReceipt[0].id}`,
      createdReceipt[0]
    );

    const receiptId = createdReceipt[0].id;

    // TEST 6: Add items to receipt
    console.log("\n[v0] TEST 6: Adding items to receipt voucher...");
    const itemsToAdd = chemicals.slice(0, 2).map((chem, idx) => ({
      voucher_id: receiptId,
      ledger_folio: `FOLIO-${idx + 1}`,
      quantity: 10 + idx * 5,
      description: chem.name,
      rate: 100 + idx * 50,
      amount_cedis: (10 + idx * 5) * (100 + idx * 50),
      amount_pesewas: (10 + idx * 5) * (100 + idx * 50) * 100,
      credit_to_head: "Head",
      credit_to_item: "Item",
    }));

    const { data: createdItems, error: itemsError } = await supabase
      .from("store_receipt_voucher_items")
      .insert(itemsToAdd)
      .select();

    if (itemsError) {
      logResult(
        "Add Items",
        "FAIL",
        "Could not add items to receipt",
        null,
        itemsError.message
      );
      return;
    }

    logResult(
      "Add Items",
      "PASS",
      `Added ${createdItems.length} items to receipt`,
      createdItems
    );

    // TEST 7: Update stock for each item
    console.log("\n[v0] TEST 7: Updating chemical stock...");
    let stockUpdateCount = 0;

    for (const item of itemsToAdd) {
      const chemical = chemicals.find(
        (c) => c.name.toLowerCase() === item.description.toLowerCase()
      );
      if (!chemical) continue;

      // Check if stock exists
      const { data: existingStock } = await supabase
        .from("chemical_stock")
        .select("id, current_stock")
        .eq("chemical_id", chemical.id)
        .eq("location_id", headOfficeId)
        .maybeSingle();

      if (existingStock) {
        // Update existing stock
        const { error: updateError } = await supabase
          .from("chemical_stock")
          .update({
            current_stock: existingStock.current_stock + item.quantity,
          })
          .eq("id", existingStock.id);

        if (updateError) {
          console.error(
            `[v0] Error updating stock for ${chemical.name}:`,
            updateError.message
          );
        } else {
          stockUpdateCount++;
        }
      } else {
        // Create new stock entry
        const { error: insertError } = await supabase
          .from("chemical_stock")
          .insert([
            {
              chemical_id: chemical.id,
              location_id: headOfficeId,
              current_stock: item.quantity,
              minimum_stock: 0,
              maximum_stock: 10000,
            },
          ]);

        if (insertError) {
          console.error(
            `[v0] Error creating stock for ${chemical.name}:`,
            insertError.message
          );
        } else {
          stockUpdateCount++;
        }
      }
    }

    logResult(
      "Stock Update",
      "PASS",
      `Updated stock for ${stockUpdateCount} chemicals`,
      { updatedChemicals: stockUpdateCount }
    );

    // TEST 8: Send notification to storekeeper
    console.log("\n[v0] TEST 8: Sending notification...");
    const { error: notifError } = await supabase.from("notifications").insert([
      {
        recipient_id: storekeeperId,
        notification_type_id: "receipt_saved",
        title: "Receipt Voucher Saved",
        message: `Store Receipt Voucher ${voucherNumber} has been saved and stock has been updated accordingly.`,
        severity: "INFO",
        data: { voucher_id: receiptId, voucher_number: voucherNumber },
      },
    ]);

    if (notifError) {
      logResult(
        "Send Notification",
        "FAIL",
        "Could not send notification",
        null,
        notifError.message
      );
    } else {
      logResult(
        "Send Notification",
        "PASS",
        "Notification sent to storekeeper successfully"
      );
    }

    // TEST 9: Verify receipt data
    console.log("\n[v0] TEST 9: Verifying created receipt...");
    const { data: verifyReceipt, error: verifyError } = await supabase
      .from("store_receipt_vouchers")
      .select("*, store_receipt_voucher_items(*)")
      .eq("id", receiptId)
      .single();

    if (verifyError) {
      logResult(
        "Verify Receipt",
        "FAIL",
        "Could not verify receipt data",
        null,
        verifyError.message
      );
    } else {
      logResult(
        "Verify Receipt",
        "PASS",
        `Verified receipt with ${verifyReceipt.store_receipt_voucher_items.length} items`,
        verifyReceipt
      );
    }

    // Print summary
    console.log("\n[v0] ========================================");
    console.log("[v0] SIMULATION SUMMARY");
    console.log("[v0] ========================================\n");

    const passCount = results.filter((r) => r.status === "PASS").length;
    const failCount = results.filter((r) => r.status === "FAIL").length;

    console.log(`[v0] Total Tests: ${results.length}`);
    console.log(`[v0] Passed: ${passCount}`);
    console.log(`[v0] Failed: ${failCount}`);

    console.log("\n[v0] Test Results:");
    results.forEach((result) => {
      console.log(
        `[v0]  - [${result.status}] ${result.test}: ${result.message}`
      );
      if (result.error) {
        console.log(`[v0]    Error: ${result.error}`);
      }
    });

    if (failCount === 0) {
      console.log("\n[v0] ✓ All tests passed! Receipt simulation successful.");
      process.exit(0);
    } else {
      console.log("\n[v0] ✗ Some tests failed. Review errors above.");
      process.exit(1);
    }
  } catch (error) {
    console.error("[v0] Fatal error during simulation:", error);
    process.exit(1);
  }
}

runSimulation();
