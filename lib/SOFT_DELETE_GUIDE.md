/**
 * SOFT DELETE IMPLEMENTATION AUDIT & GUIDE
 * =========================================
 * This document tracks the soft delete implementation across CHEMSTORE
 * Ensures all deletions are tracked and recoverable
 */

export const SOFT_DELETE_IMPLEMENTATION_GUIDE = {
  overview: `
    Soft delete (logical delete) marks records as deactivated instead of removing them from the database.
    This provides:
    - Data recovery capability
    - Audit trail for compliance
    - Relationship integrity (no orphaned records)
    - Historical data retention
  `,

  tables_with_soft_delete: [
    {
      table: "chemicals",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        reason: "deactivation_reason",
        by_user: "deactivated_by",
      },
      usage: "import { softDeleteRecord, restoreRecord } from '@/lib/soft-delete-utils'",
    },
    {
      table: "chemical_allocations_research",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
      },
    },
    {
      table: "chemical_assignments",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "chemical_issuances",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "chemical_receipts",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "chemical_categories",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "chemical_usage",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "staff_issuances",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "qcc_users",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "suppliers",
      columns: {
        deleted_flag: "is_deactivated",
        timestamp: "deactivated_at",
        by_user: "deactivated_by",
      },
    },
    {
      table: "messages",
      columns: {
        deleted_flag: null,
        timestamp: "deleted_at",
      },
    },
  ],

  best_practices: [
    "Always use softDeleteRecord() instead of manual UPDATE queries",
    "Use excludeSoftDeleted() when fetching data (default behavior)",
    "Only fetch soft-deleted records for admin/audit views",
    "Never use hard delete (.delete()) for user-facing operations",
    "Always pass userId when recording who deleted the record",
    "Include reason for audit trail when available",
    "Add deactivation reason in user-facing forms for compliance",
  ],

  example_implementations: {
    soft_delete: `
      // Correct way - using centralized utility
      import { softDeleteRecord } from '@/lib/soft-delete-utils'
      
      const result = await softDeleteRecord({
        tableName: "chemicals",
        recordId: chemicalId,
        reason: "Expired stock",
        userId: currentUserId
      })
    `,

    fetch_active_records: `
      // Automatic exclusion of soft-deleted records
      const query = supabase.from("chemicals").select("*")
      const filtered = excludeSoftDeleted(query, "chemicals")
      const { data } = await filtered
    `,

    fetch_all_including_deleted: `
      // For admin audit views only
      const query = supabase.from("chemicals").select("*")
      const all = excludeSoftDeleted(query, "chemicals", true)
      const { data } = await all
    `,

    restore_record: `
      // Recover deleted data
      import { restoreRecord } from '@/lib/soft-delete-utils'
      
      const result = await restoreRecord({
        tableName: "chemicals",
        recordId: chemicalId
      })
    `,
  },

  migration_checklist: [
    "✓ soft-delete-utils.ts created with centralized utilities",
    "✓ CRUD operations updated to use soft delete",
    "✓ Database schema has soft delete columns on all tables",
    "☐ Search all API routes and replace .delete() with softDeleteRecord()",
    "☐ Update all fetch queries to use excludeSoftDeleted()",
    "☐ Add admin views for deactivated records",
    "☐ Create audit dashboard showing deletion history",
    "☐ Add data retention policy (when to hard delete)",
    "☐ Test soft delete recovery in all modules",
    "☐ Document soft delete procedure in admin guide",
  ],

  compliance_notes: `
    - All soft-deleted records retain original data for compliance audits
    - Timestamp shows when deletion occurred
    - User ID shows who performed the deletion
    - Reason field tracks why deletion was requested
    - Data can be recovered within retention period
  `,
}
