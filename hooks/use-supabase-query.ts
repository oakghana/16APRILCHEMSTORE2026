import { useEffect, useRef, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'

interface QueryCacheEntry<T> {
  data: T | null
  error: Error | null
  timestamp: number
  fetching: boolean
}

// Global query cache with 5-minute TTL
const queryCache = new Map<string, QueryCacheEntry<any>>()
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

// Track in-flight requests to prevent duplication
const inFlightRequests = new Map<string, Promise<any>>()

export function useSupabaseQuery<T>(
  queryKey: string | null,
  queryFn: (supabase: ReturnType<typeof createClient>) => Promise<{ data: T | null; error: any }>,
  options = { revalidateOnFocus: true, deduplicate: true }
) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(true)
  const cache = useRef(queryCache)
  const inFlight = useRef(inFlightRequests)

  const fetchData = useCallback(async () => {
    if (!queryKey) {
      setLoading(false)
      return
    }

    // Check cache first
    const cachedEntry = cache.current.get(queryKey)
    if (cachedEntry && Date.now() - cachedEntry.timestamp < CACHE_TTL) {
      setData(cachedEntry.data)
      setError(cachedEntry.error)
      setLoading(false)
      return
    }

    // Check if request is already in flight (deduplication)
    if (options.deduplicate && inFlight.current.has(queryKey)) {
      try {
        const result = await inFlight.current.get(queryKey)
        setData(result.data)
        setError(result.error)
        setLoading(false)
        return
      } catch (e) {
        setError(e as Error)
        setLoading(false)
        return
      }
    }

    // Fetch new data
    setLoading(true)
    const supabase = createClient()
    const fetchPromise = queryFn(supabase)
    inFlight.current.set(queryKey, fetchPromise)

    try {
      const result = await fetchPromise
      
      // Update cache
      cache.current.set(queryKey, {
        data: result.data,
        error: result.error ? new Error(result.error.message) : null,
        timestamp: Date.now(),
        fetching: false,
      })

      setData(result.data)
      setError(result.error ? new Error(result.error.message) : null)
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Unknown error')
      setError(error)
      
      // Cache error too
      cache.current.set(queryKey, {
        data: null,
        error,
        timestamp: Date.now(),
        fetching: false,
      })
    } finally {
      setLoading(false)
      inFlight.current.delete(queryKey)
    }
  }, [queryKey, queryFn, options.deduplicate])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Cleanup cache periodically
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      for (const [key, entry] of cache.current.entries()) {
        if (now - entry.timestamp > CACHE_TTL) {
          cache.current.delete(key)
        }
      }
    }, 60 * 1000) // Clean every minute

    return () => clearInterval(interval)
  }, [])

  const revalidate = useCallback(async () => {
    inFlight.current.delete(queryKey || '')
    cache.current.delete(queryKey || '')
    await fetchData()
  }, [queryKey, fetchData])

  return { data, error, loading, revalidate }
}
