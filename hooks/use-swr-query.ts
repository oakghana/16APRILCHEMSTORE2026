import useSWR, { SWRConfiguration } from 'swr'
import { createClient } from '@/lib/supabase/client'

export interface UseSWRQueryOptions extends SWRConfiguration {
  skip?: boolean
}

/**
 * Optimized SWR-based hook for Supabase queries
 * Provides automatic caching, deduplication, revalidation, and error handling
 * 
 * Features:
 * - Automatic request deduplication (multiple identical queries return same promise)
 * - Built-in caching with configurable TTL
 * - Stale-while-revalidate pattern for better UX
 * - Exponential backoff for failed requests
 * - Conditional queries with skip option
 * 
 * @example
 * const { data, error, loading, mutate } = useSWRQuery(
 *   'users-list',
 *   async (supabase) => {
 *     const { data, error } = await supabase
 *       .from('users')
 *       .select('*')
 *     return { data, error }
 *   },
 *   { revalidateOnFocus: false }
 * )
 */
export function useSWRQuery<T>(
  key: string | null,
  fetcher: (supabase: ReturnType<typeof createClient>) => Promise<{ data: T | null; error: any }>,
  options: UseSWRQueryOptions = {}
) {
  // Skip query if key is null or skip option is true
  const shouldFetch = key && !options.skip

  const { data, error, isLoading, mutate } = useSWR(
    shouldFetch ? key : null,
    async () => {
      if (!shouldFetch) return null
      const supabase = createClient()
      const result = await fetcher(supabase)
      
      // Throw error to allow SWR error handling
      if (result.error) {
        const err = new Error(result.error?.message || 'Query failed')
        ;(err as any).details = result.error
        throw err
      }
      
      return result.data
    },
    {
      // Optimization defaults
      dedupingInterval: 2000, // Deduplicate requests within 2 seconds
      focusThrottleInterval: 300000, // Don't revalidate on focus for 5 minutes
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      revalidateIfStale: true,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
      keepPreviousData: true,
      ...options,
    }
  )

  return {
    data: data || null,
    error: error ? (error as Error).message : null,
    loading: isLoading,
    mutate, // For manual cache updates
  }
}

/**
 * Batch multiple SWR queries together for better performance
 * Useful for loading related data in parallel
 * 
 * @example
 * const results = useSWRBatch([
 *   { key: 'users', fetcher: fetchUsers },
 *   { key: 'posts', fetcher: fetchPosts },
 * ])
 */
export function useSWRBatch<T extends Record<string, any>>(
  queries: Array<{
    key: string | null
    fetcher: (supabase: ReturnType<typeof createClient>) => Promise<{ data: any; error: any }>
  }>,
  options?: UseSWRQueryOptions
) {
  const results = queries.map(({ key, fetcher }) =>
    useSWRQuery(key, fetcher, options)
  )

  const allData = results.reduce((acc, result, idx) => {
    acc[queries[idx].key || `query-${idx}`] = result.data
    return acc
  }, {} as T)

  const allErrors = results.map(r => r.error).filter(Boolean)
  const allLoading = results.some(r => r.loading)

  return {
    data: allData,
    errors: allErrors,
    loading: allLoading,
    results,
  }
}
