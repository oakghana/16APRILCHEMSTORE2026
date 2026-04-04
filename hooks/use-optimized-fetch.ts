import useSWR, { SWRConfiguration } from 'swr'
import { apiCache } from '@/lib/performance-optimizations'

/**
 * Optimized fetch hook combining SWR with intelligent caching
 * Automatically handles:
 * - Request deduplication
 * - Cache management
 * - Background revalidation
 * - Error retry
 */
export function useOptimizedFetch<T = any>(
  url: string | null,
  options?: SWRConfiguration & {
    cacheTtl?: number
    useCache?: boolean
  }
) {
  const { cacheTtl = 300, useCache = true, ...swrOptions } = options || {}

  const fetcher = async (url: string) => {
    // Check cache first
    if (useCache) {
      const cached = apiCache.get(url)
      if (cached) {
        return cached
      }
    }

    // Fetch fresh data
    const res = await fetch(url)
    if (!res.ok) throw new Error('API error')
    const data = await res.json()

    // Update cache
    if (useCache) {
      apiCache.set(url, data)
    }

    return data
  }

  const {
    data,
    error,
    isLoading,
    mutate,
  } = useSWR<T>(url, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    dedupingInterval: 60000, // 1 minute
    focusThrottleInterval: 300000, // 5 minutes
    errorRetryCount: 3,
    errorRetryInterval: 5000,
    ...swrOptions,
  })

  return {
    data,
    error,
    isLoading: isLoading && !data,
    isValidating: !error && !data,
    mutate,
  }
}

/**
 * Hook for paginated data fetching with caching
 */
export function usePaginatedFetch<T = any>(
  baseUrl: string,
  page: number = 1,
  pageSize: number = 20,
  options?: SWRConfiguration
) {
  const url = `${baseUrl}?page=${page}&pageSize=${pageSize}`
  return useOptimizedFetch<{ data: T[]; total: number }>(url, options)
}

/**
 * Hook for real-time data with polling
 */
export function useRealtimeFetch<T = any>(
  url: string | null,
  options?: SWRConfiguration & { pollInterval?: number }
) {
  const { pollInterval = 5000, ...rest } = options || {}

  return useOptimizedFetch<T>(url, {
    refreshInterval: pollInterval,
    ...rest,
  })
}

/**
 * Hook for dependent data fetching
 * Only fetches when dependency is ready
 */
export function useDependentFetch<T = any>(
  urlFn: () => string | null,
  dependency: any,
  options?: SWRConfiguration
) {
  const url = dependency ? urlFn() : null
  return useOptimizedFetch<T>(url, options)
}
