"use client"

/**
 * useSharedData — in-memory cache for reference data shared across components.
 *
 * Reference tables (chemicals, locations, users) are small and rarely change.
 * Every tab was fetching them independently on mount, causing 3-5 redundant
 * Supabase round-trips per page view.
 *
 * This module keeps a single per-session cache keyed by table name.
 * First caller fetches; subsequent callers within the TTL get the cached result
 * instantly (no network round-trip).
 */

import { createClient } from "@/lib/supabase/client"
import { useEffect, useState, useRef, useCallback } from "react"

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

interface CacheEntry<T> {
  data: T
  fetchedAt: number
}

// Module-level cache — survives component re-renders and tab switches
const cache = new Map<string, CacheEntry<any>>()
// In-flight promise deduplication — prevents duplicate concurrent requests
const inFlight = new Map<string, Promise<any>>()

function isFresh(entry: CacheEntry<any>): boolean {
  return Date.now() - entry.fetchedAt < CACHE_TTL_MS
}

async function fetchWithCache<T>(
  cacheKey: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = cache.get(cacheKey)
  if (cached && isFresh(cached)) return cached.data as T

  // Deduplicate concurrent requests for the same key
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey) as Promise<T>

  const promise = fetcher().then((data) => {
    cache.set(cacheKey, { data, fetchedAt: Date.now() })
    inFlight.delete(cacheKey)
    return data
  }).catch((err) => {
    inFlight.delete(cacheKey)
    throw err
  })

  inFlight.set(cacheKey, promise)
  return promise
}

/** Invalidate a cache key (e.g. after a write operation) */
export function invalidateCache(key: string) {
  cache.delete(key)
}

/** Invalidate all cached reference data */
export function invalidateAllCaches() {
  cache.clear()
}

// ─── Typed fetchers ───────────────────────────────────────────────────────────

export type ChemicalRef = { id: number; name: string; measurement_unit: string }
export type LocationRef = { id: number; name: string; type?: string; region_id?: number }
export type UserRef = { id: number; full_name: string; location_id?: number; region_id?: number; user_roles?: { name: string } }
export type SupplierRef = { id: number; name: string }
export type RegionRef = { id: number; name: string }

async function fetchChemicals(): Promise<ChemicalRef[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from("chemicals")
    .select("id, name, measurement_unit")
    .eq("active", true)
    .order("name")
  return data ?? []
}

async function fetchLocations(): Promise<LocationRef[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from("qcc_locations")
    .select("id, name, type, region_id")
    .eq("active", true)
    .order("name")
  return data ?? []
}

async function fetchUsers(): Promise<UserRef[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from("qcc_users")
    .select("id, full_name, location_id, region_id, user_roles(name)")
    .eq("status", "active")
    .order("full_name")
  return data ?? []
}

async function fetchSuppliers(): Promise<SupplierRef[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("active", true)
    .order("name")
  return data ?? []
}

async function fetchRegions(): Promise<RegionRef[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from("qcc_regions")
    .select("id, name")
    .order("name")
  return data ?? []
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

interface SharedData {
  chemicals: ChemicalRef[]
  locations: LocationRef[]
  users: UserRef[]
  suppliers: SupplierRef[]
  regions: RegionRef[]
  loading: boolean
  error: string | null
  refresh: () => void
}

/**
 * useSharedData — fetches all reference data in parallel with caching.
 *
 * @param needs — specify which tables you need; others are skipped for that component.
 *
 * @example
 * const { chemicals, locations, loading } = useSharedData(["chemicals", "locations"])
 */
export function useSharedData(
  needs: Array<"chemicals" | "locations" | "users" | "suppliers" | "regions"> = [
    "chemicals", "locations", "users", "suppliers", "regions",
  ]
): SharedData {
  const [chemicals, setChemicals] = useState<ChemicalRef[]>([])
  const [locations, setLocations] = useState<LocationRef[]>([])
  const [users, setUsers] = useState<UserRef[]>([])
  const [suppliers, setSuppliers] = useState<SupplierRef[]>([])
  const [regions, setRegions] = useState<RegionRef[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const needsRef = useRef(needs)
  needsRef.current = needs

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const promises: Promise<void>[] = []

      if (needsRef.current.includes("chemicals")) {
        promises.push(
          fetchWithCache("chemicals", fetchChemicals).then(setChemicals)
        )
      }
      if (needsRef.current.includes("locations")) {
        promises.push(
          fetchWithCache("locations", fetchLocations).then(setLocations)
        )
      }
      if (needsRef.current.includes("users")) {
        promises.push(
          fetchWithCache("users", fetchUsers).then(setUsers)
        )
      }
      if (needsRef.current.includes("suppliers")) {
        promises.push(
          fetchWithCache("suppliers", fetchSuppliers).then(setSuppliers)
        )
      }
      if (needsRef.current.includes("regions")) {
        promises.push(
          fetchWithCache("regions", fetchRegions).then(setRegions)
        )
      }

      // All fetches run in parallel; cached ones resolve immediately
      await Promise.all(promises)
    } catch (err: any) {
      setError(err?.message ?? "Failed to load reference data")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { chemicals, locations, users, suppliers, regions, loading, error, refresh: load }
}
