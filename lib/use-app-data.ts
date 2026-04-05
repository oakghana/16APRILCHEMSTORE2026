"use client"

import { useState, useEffect, useCallback } from "react"

// ─── Module-scope cache — survives component unmount / tab switches ───────────
// This is the key performance trick: data fetched once is reused by all
// components without re-fetching, even when the user switches tabs.

interface AppData {
  user: any | null
  chemicals: any[]
  locations: any[]
  regions: any[]
  roles: any[]
  fetchedAt: number
}

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes
const cache: { data: AppData | null; promise: Promise<AppData> | null } = {
  data: null,
  promise: null,
}

function isCacheValid(): boolean {
  if (!cache.data) return false
  return Date.now() - cache.data.fetchedAt < CACHE_TTL_MS
}

async function fetchBootstrap(userId: string): Promise<AppData> {
  const res = await fetch(`/api/bootstrap?userId=${userId}`, {
    // Use Next.js cache — revalidate every 5 minutes on the server too
    next: { revalidate: 300 },
  } as any)
  if (!res.ok) throw new Error("Failed to fetch bootstrap data")
  return res.json()
}

export function invalidateAppData() {
  cache.data = null
  cache.promise = null
}

// ─── Main hook ────────────────────────────────────────────────────────────────
export function useAppData() {
  const [data, setData] = useState<AppData | null>(cache.data)
  const [loading, setLoading] = useState(!isCacheValid())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    // Already cached and fresh — use immediately
    if (isCacheValid() && cache.data) {
      setData(cache.data)
      setLoading(false)
      return
    }

    // Another component already triggered the fetch — wait for it
    if (cache.promise) {
      try {
        const result = await cache.promise
        setData(result)
      } catch (e: any) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
      return
    }

    // First caller — kick off the fetch
    const stored = typeof window !== "undefined" ? localStorage.getItem("qcc_user") : null
    if (!stored) {
      setLoading(false)
      return
    }

    let userId: string
    try {
      userId = JSON.parse(stored).id
    } catch {
      setLoading(false)
      return
    }

    setLoading(true)
    cache.promise = fetchBootstrap(String(userId))

    try {
      const result = await cache.promise
      cache.data = result
      cache.promise = null
      setData(result)
    } catch (e: any) {
      cache.promise = null
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Convenience accessors
  const user = data?.user ?? null
  const chemicals = data?.chemicals ?? []
  const locations = data?.locations ?? []
  const regions = data?.regions ?? []
  const roles = data?.roles ?? []

  // Chemical lookup map — O(1) access by id, memoised from cache
  const chemicalsById = Object.fromEntries(chemicals.map((c: any) => [c.id, c]))
  const locationsById = Object.fromEntries(locations.map((l: any) => [l.id, l]))

  return {
    user,
    chemicals,
    locations,
    regions,
    roles,
    chemicalsById,
    locationsById,
    loading,
    error,
    refresh: invalidateAppData,
  }
}
