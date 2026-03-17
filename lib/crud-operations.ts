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
}): Promise<CRUDResponse<any[]>> {
  try {
    const supabase = await getSupabaseClient()

    let query = supabase.from("chemicals").select("*")

    if (!filters?.includeInactive) {
      query = query.eq("active", true)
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
 * DELETE: Remove a chemical
 */
export async function deleteChemical(id: number): Promise<CRUDResponse> {
  try {
    const supabase = await getSupabaseClient()

    const { error } = await supabase
      .from("chemicals")
      .delete()
      .eq("id", id)

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to delete chemical",
      }
    }

    return {
      success: true,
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
