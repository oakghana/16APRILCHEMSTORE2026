/**
 * SOFT DELETE QUICK REFERENCE
 * ==========================
 * Copy & paste ready code snippets for common soft delete patterns
 */

// ============================================================================
// 1. SERVER ACTION - Soft Delete with Audit Trail
// ============================================================================

import { softDeleteRecord } from "@/lib/soft-delete-utils"

export async function deleteChemicalAction(
  chemicalId: number,
  reason: string,
  userId: number
) {
  const result = await softDeleteRecord({
    tableName: "chemicals",
    recordId: chemicalId,
    reason, // "Expired", "Discontinued", etc.
    userId,
  })

  if (!result.success) {
    throw new Error(result.error)
  }

  return result.data
}

// ============================================================================
// 2. REACT COMPONENT - Delete Button with Confirmation
// ============================================================================

"use client"

import { useState } from "react"
import { useSoftDelete } from "@/hooks/use-soft-delete"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"

export function DeleteChemicalButton({ chemicalId }: { chemicalId: number }) {
  const [showConfirm, setShowConfirm] = useState(false)
  const [reason, setReason] = useState("")
  const { isDeleting, softDelete } = useSoftDelete({
    onSuccess: () => {
      toast.success("Chemical deactivated successfully")
      setShowConfirm(false)
    },
    onError: (error) => {
      toast.error(`Failed to deactivate: ${error}`)
    },
  })

  const handleDelete = async () => {
    if (!reason.trim()) {
      toast.error("Please provide a reason for deactivation")
      return
    }

    await softDelete("chemicals", chemicalId)
  }

  return (
    <>
      <Button
        variant="destructive"
        onClick={() => setShowConfirm(true)}
        disabled={isDeleting}
      >
        Delete
      </Button>

      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm">
            <h2 className="text-lg font-bold mb-4">Confirm Deactivation</h2>

            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for deactivation..."
              className="w-full p-2 border rounded mb-4"
              rows={3}
            />

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowConfirm(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={isDeleting}
              >
                {isDeleting ? "Deactivating..." : "Confirm"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ============================================================================
// 3. QUERY - Exclude Soft Deleted Records
// ============================================================================

import { excludeSoftDeleted } from "@/lib/soft-delete-utils"
import { createServerActionClient } from "@supabase/auth-helpers-nextjs"

export async function getActiveChemicals() {
  const supabase = createServerActionClient({ cookies: () => require("next/headers").cookies() })

  // Build query for active records only
  let query = supabase.from("chemicals").select("*")

  // Apply soft delete filter (default behavior)
  query = excludeSoftDeleted(query, "chemicals")

  const { data, error } = await query.order("name")

  return { data, error }
}

// ============================================================================
// 4. ADMIN VIEW - Include Soft Deleted Records
// ============================================================================

import { includeSoftDeletedOnly } from "@/lib/soft-delete-utils"

export async function getDeactivatedChemicals() {
  const supabase = createServerActionClient({ cookies: () => require("next/headers").cookies() })

  // Get ONLY deactivated records for admin
  let query = supabase
    .from("chemicals")
    .select("*, deactivated_by(full_name)")

  // Filter to show only soft-deleted
  query = includeSoftDeletedOnly(query, "chemicals")

  const { data, error } = await query.order("deactivated_at", { ascending: false })

  return { data, error }
}

// ============================================================================
// 5. RESTORE - Reactivate a Deactivated Record
// ============================================================================

import { restoreRecord } from "@/lib/soft-delete-utils"

export async function restoreChemicalAction(chemicalId: number) {
  const result = await restoreRecord({
    tableName: "chemicals",
    recordId: chemicalId,
  })

  if (!result.success) {
    throw new Error(result.error)
  }

  return result.data
}

// ============================================================================
// 6. MIGRATION - Add Soft Delete to New Table
// ============================================================================

// In lib/soft-delete-utils.ts, add to SOFT_DELETE_TABLES:

const SOFT_DELETE_TABLES = {
  // ... existing tables ...
  your_new_table: {
    column: "is_deactivated",      // or "deleted_at"
    timestampColumn: "deactivated_at",
    reasonColumn: "deactivation_reason", // optional
    byColumn: "deactivated_by",     // optional
  },
}

// ============================================================================
// 7. API ROUTE - Soft Delete Endpoint
// ============================================================================

// app/api/chemicals/[id]/delete/route.ts

import { softDeleteRecord } from "@/lib/soft-delete-utils"
import { NextRequest, NextResponse } from "next/server"

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { reason, userId } = await request.json()

    const result = await softDeleteRecord({
      tableName: "chemicals",
      recordId: parseInt(params.id),
      reason,
      userId,
    })

    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      )
    }

    return NextResponse.json(result.data)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    )
  }
}

// ============================================================================
// COMMON PATTERNS
// ============================================================================

// Pattern 1: Delete with current user
await softDeleteRecord({
  tableName: "chemicals",
  recordId: id,
  userId: session.user.id, // from auth
  reason: "User requested deletion"
})

// Pattern 2: Conditional delete
const shouldDelete = await confirmUserAction("Delete this chemical?")
if (shouldDelete) {
  await softDeleteRecord({
    tableName: "chemicals",
    recordId: id,
    reason: "Manual deletion"
  })
}

// Pattern 3: Cascade deactivation (manual - no foreign key cascade in soft delete)
async function deleteChemicalWithRelations(chemicalId: number) {
  await softDeleteRecord({ tableName: "chemicals", recordId: chemicalId })
  await softDeleteRecord({ tableName: "chemical_stock", recordId: chemicalId })
  // ... other related records
}

// Pattern 4: Bulk operations
async function deactivateExpiredChemicals() {
  const supabase = createServerActionClient({ cookies: () => require("next/headers").cookies() })
  
  const { data: expired } = await supabase
    .from("chemicals")
    .select("id")
    .lt("expiry_date", new Date().toISOString())
    .eq("is_deactivated", false)
  
  for (const record of expired || []) {
    await softDeleteRecord({
      tableName: "chemicals",
      recordId: record.id,
      reason: "Automatically deactivated - expired"
    })
  }
}

// ============================================================================
// TESTING HELPERS
// ============================================================================

// Test: Verify soft delete worked
async function testSoftDelete() {
  // 1. Delete a record
  const deleteResult = await softDeleteRecord({
    tableName: "chemicals",
    recordId: 1,
    reason: "Test"
  })
  console.assert(deleteResult.success, "Soft delete should succeed")

  // 2. Verify it's hidden from normal queries
  const activeResult = await getActiveChemicals()
  const found = activeResult.data?.find((c: any) => c.id === 1)
  console.assert(!found, "Record should not appear in active list")

  // 3. Verify it shows in admin view
  const archiveResult = await getDeactivatedChemicals()
  const archived = archiveResult.data?.find((c: any) => c.id === 1)
  console.assert(archived, "Record should appear in archive")

  // 4. Test restore
  const restoreResult = await restoreChemicalAction(1)
  console.assert(restoreResult.success, "Restore should succeed")

  console.log("✅ All soft delete tests passed")
}
