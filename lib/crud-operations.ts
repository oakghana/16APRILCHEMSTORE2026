"use server"

import { createServerActionClient } from "@supabase/auth-helpers-nextjs"
import { cookies } from "next/headers"

/**
 * Centralized CRUD operations with optimistic updates
 * All operations return { success: boolean, data?: any, error?: string }
 */

interface CRUDResponse<T = any> {
  success: boolean
  data?: T
  error?: string
}

async function getSupabaseClient() {
  const cookieStore = cookies()
  return createServerActionClient({ cookies: () => cookieStore })
}

/**
 * CREATE: Add a new chemical
 */
export async function createChemical(data: {
  name: string
  description: string
  measurement_unit: string
  safety_notes: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemicals")
      .insert([{
        ...data,
        active: true,
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to create chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * READ: Fetch chemicals with optional filtering
 */
export async function getChemicals(filters?: {
  searchTerm?: string
  locationId?: number
  includeInactive?: boolean
  includeDeactivated?: boolean
}): Promise<CRUDResponse<any[]>> {
  try {
    const supabase = await getSupabaseClient()

    let query = supabase.from("chemicals").select("*")

    if (!filters?.includeInactive) {
      query = query.eq("active", true)
    }

    // By default, exclude deactivated chemicals
    if (!filters?.includeDeactivated) {
      query = query.eq("is_deactivated", false)
    }

    if (filters?.searchTerm) {
      query = query.or(
        `name.ilike.%${filters.searchTerm}%,description.ilike.%${filters.searchTerm}%`
      )
    }

    const { data, error } = await query.order("name")

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to fetch chemicals",
      }
    }

    return {
      success: true,
      data: data || [],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * UPDATE: Edit an existing chemical
 */
export async function updateChemical(
  id: number,
  data: {
    name?: string
    description?: string
    measurement_unit?: string
    safety_notes?: string
  }
): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemicals")
      .update(data)
      .eq("id", id)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to update chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * DEACTIVATE: Mark a chemical as deactivated (soft delete)
 */
export async function deactivateChemical(id: number, reason?: string): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemicals")
      .update({
        is_deactivated: true,
        deactivated_at: new Date().toISOString(),
        deactivation_reason: reason,
      })
      .eq("id", id)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to deactivate chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * REACTIVATE: Mark a chemical as active again
 */
export async function reactivateChemical(id: number): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemicals")
      .update({
        is_deactivated: false,
        deactivated_at: null,
        deactivation_reason: null,
      })
      .eq("id", id)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to reactivate chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * ADD STOCK: Add chemical stock to a location
 */
export async function addChemicalStock(data: {
  chemical_id: number
  location_id: number
  quantity: number
  expiry_date?: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_stock")
      .insert([{
        ...data,
        status: "active",
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to add stock",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * ISSUE CHEMICAL: Create a chemical issuance
 */
export async function issueChemical(data: {
  chemical_id: number
  location_id: number
  quantity: number
  issued_to?: string
  notes?: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_issuances")
      .insert([{
        ...data,
        issued_at: new Date().toISOString(),
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to issue chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * RECEIVE CHEMICAL: Create a chemical receipt
 */
export async function receiveChemical(data: {
  chemical_id: number
  location_id: number
  quantity: number
  supplier_id?: number
  notes?: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_receipts")
      .insert([{
        ...data,
        received_at: new Date().toISOString(),
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to receive chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * UPDATE STOCK: Adjust stock quantity
 */
export async function updateStockQuantity(
  stockId: number,
  quantity: number
): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_stock")
      .update({ quantity })
      .eq("id", stockId)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to update stock",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * DEACTIVATE: Mark a chemical category as deactivated
 */
export async function deactivateCategory(id: number, reason?: string): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_categories")
      .update({
        is_deactivated: true,
        deactivated_at: new Date().toISOString(),
        deactivation_reason: reason,
      })
      .eq("id", id)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to deactivate category",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * DEACTIVATE: Mark a supplier as deactivated
 */
export async function deactivateSupplier(id: number, reason?: string): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("suppliers")
      .update({
        is_deactivated: true,
        deactivated_at: new Date().toISOString(),
        deactivation_reason: reason,
      })
      .eq("id", id)
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to deactivate supplier",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * ALLOCATE CHEMICAL: Allocate chemical to research lab staff
 */
export async function allocateChemicalToResearchStaff(data: {
  chemical_id: number
  staff_id: number
  quantity: number
  supervisor_id: number
  notes?: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_allocations_research")
      .insert([{
        ...data,
        allocated_at: new Date().toISOString(),
        status: "pending_approval",
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to allocate chemical",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * LOG CHEMICAL USAGE: Record chemical usage by research staff
 */
export async function logChemicalUsage(data: {
  allocation_id: number
  staff_id: number
  quantity_used: number
  purpose: string
  experiment_name?: string
  date_used: string
  notes?: string
}): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { data: result, error } = await supabase
      .from("chemical_usage_log")
      .insert([{
        ...data,
        logged_at: new Date().toISOString(),
        status: "pending_approval",
      }])
      .select()

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to log chemical usage",
      }
    }

    return {
      success: true,
      data: result?.[0],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * GET RESEARCH LAB ALLOCATIONS: Fetch allocations for a staff member
 */
export async function getResearchLabAllocations(staffId: number): Promise<CRUDResponse<any[]>> {
  try {
    const supabase = await getSupabaseClient()

    const { data, error } = await supabase
      .from("chemical_allocations_research")
      .select(
        `
        *,
        chemicals(name, description, measurement_unit, safety_notes),
        qcc_users(full_name, email)
      `
      )
      .eq("allocated_to_user_id", staffId)
      .neq("is_deactivated", true)
      .order("allocated_at", { ascending: false })

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to fetch allocations",
      }
    }

    return {
      success: true,
      data: data || [],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

/**
 * GET CHEMICAL USAGE HISTORY: Fetch usage logs for a chemical allocation
 */
export async function getChemicalUsageHistory(allocationId: number): Promise<CRUDResponse<any[]>> {
  try {
    const supabase = await getSupabaseClient()

    const { data, error } = await supabase
      .from("chemical_usage_log")
      .select(
        `
        *,
        qcc_users(full_name, email)
      `
      )
      .eq("chemical_allocation_id", allocationId)
      .or("is_deactivated.is.null,is_deactivated.eq.false")
      .order("usage_date", { ascending: false })

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to fetch usage history",
      }
    }

    return {
      success: true,
      data: data || [],
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}
