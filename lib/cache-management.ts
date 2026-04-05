/**
 * Advanced Cache Management & Request Deduplication
 * Implements stale-while-revalidate, cache strategies, and smart invalidation
 */

export type CacheStrategy = 'stale-while-revalidate' | 'cache-first' | 'network-first' | 'network-only'

interface CacheEntry<T> {
  data: T
  timestamp: number
  etag?: string
  status: 'fresh' | 'stale' | 'error'
}

interface CacheConfig {
  strategy: CacheStrategy
  ttl: number
  staleWhileRevalidate?: number
  tags?: string[]
}

/**
 * Advanced Cache Manager with multiple strategies
 * - stale-while-revalidate: Return stale data, revalidate in background
 * - cache-first: Return cache if available, fallback to network
 * - network-first: Always fetch, fallback to cache on error
 * - network-only: Always fetch, no caching
 * 
 * @example
 * const cache = new CacheManager()
 * const data = await cache.get(
 *   'api/users/123',
 *   () => fetch('/api/users/123').then(r => r.json()),
 *   { strategy: 'stale-while-revalidate', ttl: 60000 }
 * )
 */
export class CacheManager<T = any> {
  private cache: Map<string, CacheEntry<T>> = new Map()
  private revalidating: Map<string, Promise<T>> = new Map()
  private tagIndex: Map<string, Set<string>> = new Map()
  private listeners: Set<(key: string) => void> = new Set()

  async get(
    key: string,
    fetcher: () => Promise<T>,
    config: CacheConfig
  ): Promise<T> {
    const { strategy, ttl, staleWhileRevalidate = ttl * 2 } = config
    const cached = this.cache.get(key)
    const now = Date.now()

    // Cache-first strategy
    if (strategy === 'cache-first' && cached) {
      if (now - cached.timestamp < ttl) {
        return cached.data
      }
      // Stale cache, revalidate in background
      this.revalidateInBackground(key, fetcher, config)
      return cached.data
    }

    // Stale-while-revalidate strategy
    if (strategy === 'stale-while-revalidate' && cached) {
      if (now - cached.timestamp < ttl) {
        return cached.data // Fresh data
      }
      if (now - cached.timestamp < staleWhileRevalidate) {
        // Return stale data, revalidate in background
        this.revalidateInBackground(key, fetcher, config)
        return cached.data
      }
    }

    // Network-first strategy
    if (strategy === 'network-first') {
      try {
        return await this.fetchWithDedup(key, fetcher, config)
      } catch (error) {
        if (cached) return cached.data
        throw error
      }
    }

    // Default: fetch fresh data
    return this.fetchWithDedup(key, fetcher, config)
  }

  private async fetchWithDedup(
    key: string,
    fetcher: () => Promise<T>,
    config: CacheConfig
  ): Promise<T> {
    // Return existing request if already in flight
    if (this.revalidating.has(key)) {
      return this.revalidating.get(key)!
    }

    const promise = fetcher()
      .then(data => {
        this.set(key, data, config)
        this.revalidating.delete(key)
        return data
      })
      .catch(error => {
        this.revalidating.delete(key)
        throw error
      })

    this.revalidating.set(key, promise)
    return promise
  }

  private async revalidateInBackground(
    key: string,
    fetcher: () => Promise<T>,
    config: CacheConfig
  ) {
    // Don't revalidate if already in flight
    if (this.revalidating.has(key)) return

    try {
      const data = await fetcher()
      this.set(key, data, config)
    } catch (error) {
      console.error(`[v0] Cache revalidation failed for key: ${key}`, error)
    }
  }

  set(key: string, data: T, config?: CacheConfig) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      status: 'fresh',
    })

    // Index tags for batch invalidation
    if (config?.tags) {
      config.tags.forEach(tag => {
        if (!this.tagIndex.has(tag)) {
          this.tagIndex.set(tag, new Set())
        }
        this.tagIndex.get(tag)!.add(key)
      })
    }

    this.notifyListeners(key)
  }

  invalidate(keyOrTag: string) {
    const isTag = keyOrTag.includes(':') || keyOrTag.includes('/')
    const keysToInvalidate = new Set<string>()

    if (this.tagIndex.has(keyOrTag)) {
      // Invalidate by tag
      this.tagIndex.get(keyOrTag)?.forEach(key => keysToInvalidate.add(key))
    } else {
      // Invalidate by key
      keysToInvalidate.add(keyOrTag)
    }

    keysToInvalidate.forEach(key => {
      this.cache.delete(key)
      this.notifyListeners(key)
    })
  }

  invalidateAll() {
    this.cache.clear()
    this.revalidating.clear()
    this.tagIndex.clear()
  }

  subscribe(listener: (key: string) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notifyListeners(key: string) {
    this.listeners.forEach(listener => listener(key))
  }

  getStats() {
    return {
      size: this.cache.size,
      revalidating: this.revalidating.size,
      tags: this.tagIndex.size,
    }
  }
}

/**
 * Request Deduplication Service
 * Automatically deduplicates identical requests
 * 
 * @example
 * const dedup = new RequestDeduplicator()
 * const result1 = dedup.execute('user:1', () => api.getUser(1))
 * const result2 = dedup.execute('user:1', () => api.getUser(1)) // Returns same promise
 */
export class RequestDeduplicator {
  private pending: Map<string, Promise<any>> = new Map()

  async execute<T>(
    key: string,
    fn: () => Promise<T>,
    timeout: number = 30000
  ): Promise<T> {
    // Return existing promise if request is in flight
    if (this.pending.has(key)) {
      return this.pending.get(key)!
    }

    // Create timeout promise
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Request timeout for key: ${key}`)), timeout)
    })

    // Race between actual request and timeout
    const promise = Promise.race([fn(), timeoutPromise])
      .then(result => {
        this.pending.delete(key)
        return result
      })
      .catch(error => {
        this.pending.delete(key)
        throw error
      })

    this.pending.set(key, promise)
    return promise
  }

  cancel(key?: string) {
    if (key) {
      this.pending.delete(key)
    } else {
      this.pending.clear()
    }
  }

  size() {
    return this.pending.size
  }
}

/**
 * Global cache instance for shared data across the app
 * Uses stale-while-revalidate strategy by default
 */
export const globalCache = new CacheManager()

/**
 * Global deduplicator for preventing duplicate API calls
 */
export const globalDeduplicator = new RequestDeduplicator()

/**
 * Hook for using the global cache in components
 * Automatically subscribes to cache changes
 * 
 * @example
 * const data = useCacheValue('api/users', null)
 * // Component re-renders when cache is invalidated
 */
export function useCacheValue<T>(key: string, defaultValue: T): T {
  const [value, setValue] = React.useState(defaultValue)

  React.useEffect(() => {
    // Subscribe to cache changes
    const unsubscribe = globalCache.subscribe((changedKey) => {
      if (changedKey === key) {
        // Re-fetch from cache if this key changed
        const entry = (globalCache as any).cache.get(key)
        if (entry) {
          setValue(entry.data)
        }
      }
    })

    return unsubscribe
  }, [key])

  return value
}

/**
 * Hook for automatic cache invalidation on mutations
 * 
 * @example
 * const { mutate } = useCacheMutation(
 *   'api/users',
 *   async (data) => {
 *     await api.updateUser(data)
 *   },
 *   { invalidate: ['api/users', 'api/users-list'] } // Tags to invalidate
 * )
 */
export function useCacheMutation<T, R = any>(
  key: string,
  mutationFn: (data: T) => Promise<R>,
  options?: { invalidate?: string[] }
) {
  const [isPending, setIsPending] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)

  const mutate = React.useCallback(
    async (data: T) => {
      setIsPending(true)
      setError(null)

      try {
        const result = await mutationFn(data)

        // Invalidate related cache entries
        options?.invalidate?.forEach(tag => globalCache.invalidate(tag))

        return result
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err))
        setError(error)
        throw error
      } finally {
        setIsPending(false)
      }
    },
    [mutationFn, options]
  )

  return { mutate, isPending, error }
}

// Import React for hooks
import * as React from 'react'
