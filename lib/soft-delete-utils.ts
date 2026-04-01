"use server"

import { createServerActionClient } from "@supabase/auth-helpers-nextjs"
import { cookies } from "next/headers"

/**
 * Centralized soft delete utilities for consistent data archival
 * Ensures all tables using soft delete follow the same pattern
 */

interface SoftDeleteOptions {
  tableName: string
  recordId: string | number
  reason?: string
  userId?: number | string
}

interface RestoreOptions {
  tableName: string
  recordId: string | number
  userId?: number | string
}

async function getSupabaseClient() {
  const cookieStore = cookies()
  return createServerActionClient({ cookies: () => cookieStore })
}

/**
 * List of tables that use soft delete with their column configurations
 */
const SOFT_DELETE_TABLES = {
  chemicals: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: "deactivation_reason",
    byColumn: "deactivated_by",
  },
  chemical_allocations_research: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: "deactivation_reason",
    byColumn: null,
  },
  chemical_assignments: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  chemical_issuances: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  chemical_receipts: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  chemical_categories: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  chemical_usage: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  staff_issuances: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  qcc_users: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  suppliers: {
    column: "is_deactivated",
    timestampColumn: "deactivated_at",
    reasonColumn: null,
    byColumn: "deactivated_by",
  },
  messages: {
    column: null,
    timestampColumn: "deleted_at",
    reasonColumn: null,
    byColumn: null,
  },
}

/**
 * Soft delete a record by marking it as deactivated
 */
export async function softDeleteRecord(options: SoftDeleteOptions & { userId?: number }) {
  try {
    const supabase = await getSupabaseClient()
    const config = SOFT_DELETE_TABLES[options.tableName as keyof typeof SOFT_DELETE_TABLES]

    if (!config) {
      return {
        success: false,
        error: `Soft delete not configured for table: ${options.tableName}`,
      }
    }

    const updateData: any = {}

    // Set deactivation flag
    if (config.column) {
      updateData[config.column] = true
    }

    // Set timestamp
    if (config.timestampColumn) {
      updateData[config.timestampColumn] = new Date().toISOString()
    }

    // Set reason if provided and column exists
    if (options.reason && config.reasonColumn) {
      updateData[config.reasonColumn] = options.reason
    }

    // Set who performed the deletion
    if (options.userId && config.byColumn) {
      updateData[config.byColumn] = options.userId
    }

    const { data, error } = await supabase
      .from(options.tableName)
      .update(updateData)
      .eq("id", options.recordId)
      .select()

    if (error) {
      return {
        success: false,
        error: `Failed to soft delete from ${options.tableName}: ${error.message}`,
      }
    }

    return {
      success: true,
      data: data?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error during soft delete",
    }
  }
}

/**
 * Restore a soft-deleted record
 */
export async function restoreRecord(options: RestoreOptions & { userId?: number }) {
  try {
    const supabase = await getSupabaseClient()
    const config = SOFT_DELETE_TABLES[options.tableName as keyof typeof SOFT_DELETE_TABLES]

    if (!config) {
      return {
        success: false,
        error: `Soft delete not configured for table: ${options.tableName}`,
      }
    }

    const updateData: any = {}

    // Clear deactivation flag
    if (config.column) {
      updateData[config.column] = false
    }

    // Clear timestamp
    if (config.timestampColumn) {
      updateData[config.timestampColumn] = null
    }

    // Clear reason
    if (config.reasonColumn) {
      updateData[config.reasonColumn] = null
    }

    const { data, error } = await supabase
      .from(options.tableName)
      .update(updateData)
      .eq("id", options.recordId)
      .select()

    if (error) {
      return {
        success: false,
        error: `Failed to restore from ${options.tableName}: ${error.message}`,
      }
    }

    return {
      success: true,
      data: data?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error during restore",
    }
  }
}

/**
 * Build a query that excludes soft-deleted records by default
 */
export function excludeSoftDeleted(
  query: any,
  tableName: string,
  includeDeactivated: boolean = false
): any {
  if (includeDeactivated) {
    return query
  }

  const config = SOFT_DELETE_TABLES[tableName as keyof typeof SOFT_DELETE_TABLES]

  if (!config) {
    return query
  }

  // Exclude soft-deleted records
  if (config.column) {
    return query.eq(config.column, false)
  }

  if (config.timestampColumn) {
    return query.is(config.timestampColumn, null)
  }

  return query
}

/**
 * Build a query that includes ONLY soft-deleted records (for admin/audit views)
 */
export function includeSoftDeletedOnly(query: any, tableName: string): any {
  const config = SOFT_DELETE_TABLES[tableName as keyof typeof SOFT_DELETE_TABLES]

  if (!config) {
    return query
  }

  if (config.column) {
    return query.eq(config.column, true)
  }

  if (config.timestampColumn) {
    return query.not(config.timestampColumn, "is", null)
  }

  return query
}

/**
 * Permanently delete a record (only for authorized users/data retention policies)
 * WARNING: This is a hard delete and cannot be undone
 */
export async function permanentlyDeleteRecord(
  tableName: string,
  recordId: string | number
) {
  try {
    const supabase = await getSupabaseClient()

    const { error } = await supabase
      .from(tableName)
      .delete()
      .eq("id", recordId)

    if (error) {
      return {
        success: false,
        error: `Failed to permanently delete from ${tableName}: ${error.message}`,
      }
    }

    return {
      success: true,
      message: `Record permanently deleted from ${tableName}`,
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error during permanent delete",
    }
  }
}
