/**
 * Performance Optimization Utilities for CHEMSTORE
 * Provides caching, debouncing, batching, and other performance enhancements
 */

import { useCallback, useEffect, useRef, useState, useMemo } from 'react'

/**
 * Request cache with TTL (Time To Live)
 */
class RequestCache {
  private cache: Map<string, { data: any; timestamp: number }> = new Map()
  private ttl: number // milliseconds

  constructor(ttlSeconds: number = 300) {
    this.ttl = ttlSeconds * 1000
  }

  get(key: string): any | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    const age = Date.now() - entry.timestamp
    if (age > this.ttl) {
      this.cache.delete(key)
      return null
    }

    return entry.data
  }

  set(key: string, data: any): void {
    this.cache.set(key, { data, timestamp: Date.now() })
  }

  clear(): void {
    this.cache.clear()
  }

  has(key: string): boolean {
    return this.get(key) !== null
  }
}

// Singleton instances for different cache contexts
export const apiCache = new RequestCache(300) // 5 minutes
export const userCache = new RequestCache(600) // 10 minutes
export const chemicalCache = new RequestCache(900) // 15 minutes

/**
 * Custom hook for debounced search/filter operations
 */
export function useDebounce<T>(value: T, delayMs: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delayMs)

    return () => clearTimeout(handler)
  }, [value, delayMs])

  return debouncedValue
}

/**
 * Batch request utility for combining multiple requests
 */
interface BatchRequest {
  id: string
  fn: () => Promise<any>
}

class BatchProcessor {
  private queue: BatchRequest[] = []
  private isProcessing = false
  private timeout: NodeJS.Timeout | null = null
  private batchSize = 10
  private maxWaitTime = 100 // milliseconds

  async add(request: BatchRequest): Promise<any> {
    return new Promise((resolve, reject) => {
      this.queue.push({ ...request, resolve, reject })
      if (this.queue.length >= this.batchSize) {
        this.flush()
      } else if (!this.timeout) {
        this.timeout = setTimeout(() => this.flush(), this.maxWaitTime)
      }
    })
  }

  private async flush() {
    if (this.isProcessing || this.queue.length === 0) return

    if (this.timeout) {
      clearTimeout(this.timeout)
      this.timeout = null
    }

    this.isProcessing = true
    const batch = this.queue.splice(0, this.batchSize)

    try {
      const results = await Promise.all(batch.map(r => r.fn()))
      batch.forEach((req, idx) => (req as any).resolve(results[idx]))
    } catch (error) {
      batch.forEach(req => (req as any).reject(error))
    }

    this.isProcessing = false

    if (this.queue.length > 0) {
      this.flush()
    }
  }
}

export const batchProcessor = new BatchProcessor()

/**
 * Lazy loading hook for intersection observer
 */
export function useLazyLoad(ref: React.RefObject<HTMLElement>): boolean {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (!ref.current) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true)
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.1 }
    )

    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])

  return isVisible
}

/**
 * Optimized fetch wrapper with caching and error handling
 */
export async function optimizedFetch(
  url: string,
  options: {
    cache?: boolean
    cacheKey?: string
    cacheTtl?: number
    signal?: AbortSignal
  } = {}
): Promise<any> {
  const { cache = true, cacheKey = url, cacheTtl = 300 } = options

  if (cache) {
    const cached = apiCache.get(cacheKey)
    if (cached) {
      return cached
    }
  }

  try {
    const response = await fetch(url, {
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const data = await response.json()

    if (cache) {
      apiCache.set(cacheKey, data)
    }

    return data
  } catch (error) {
    console.error(`[optimizedFetch] Error fetching ${url}:`, error)
    throw error
  }
}

/**
 * Hook for progressive data loading with streaming
 */
export function useProgressiveLoad<T>(
  url: string,
  options?: { initialData?: T; autoFetch?: boolean }
) {
  const [data, setData] = useState<T | null>(options?.initialData || null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  const fetchData = useCallback(async () => {
    abortControllerRef.current = new AbortController()
    setLoading(true)
    setError(null)

    try {
      const result = await optimizedFetch(url, {
        cache: true,
        signal: abortControllerRef.current.signal,
      })
      setData(result)
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setError(err)
      }
    } finally {
      setLoading(false)
    }
  }, [url])

  useEffect(() => {
    if (options?.autoFetch !== false) {
      fetchData()
    }

    return () => {
      abortControllerRef.current?.abort()
    }
  }, [fetchData, options?.autoFetch])

  return { data, loading, error, refetch: fetchData }
}

/**
 * Memoization helper for expensive computations
 */
export function memoize<T extends (...args: any[]) => any>(fn: T, cacheSize = 100): T {
  const cache = new Map()

  return ((...args: any[]) => {
    const key = JSON.stringify(args)

    if (cache.has(key)) {
      return cache.get(key)
    }

    const result = fn(...args)
    cache.set(key, result)

    if (cache.size > cacheSize) {
      const firstKey = cache.keys().next().value
      cache.delete(firstKey)
    }

    return result
  }) as T
}

/**
 * Performance monitoring utility
 */
export class PerformanceMonitor {
  private marks: Map<string, number> = new Map()

  mark(label: string): void {
    this.marks.set(label, performance.now())
  }

  measure(label: string): number {
    const startTime = this.marks.get(label)
    if (!startTime) {
      console.warn(`[PerformanceMonitor] No mark found for ${label}`)
      return 0
    }

    const duration = performance.now() - startTime
    this.marks.delete(label)

    if (duration > 1000) {
      console.warn(`[PerformanceMonitor] Slow operation "${label}": ${duration.toFixed(2)}ms`)
    }

    return duration
  }

  async measureAsync<T>(label: string, fn: () => Promise<T>): Promise<T> {
    this.mark(label)
    const result = await fn()
    this.measure(label)
    return result
  }
}

export const performanceMonitor = new PerformanceMonitor()

/**
 * Pagination helper
 */
export interface PaginationState {
  page: number
  pageSize: number
  total: number
}

export function usePagination(initialPageSize = 20) {
  const [pagination, setPagination] = useState<PaginationState>({
    page: 1,
    pageSize: initialPageSize,
    total: 0,
  })

  const goToPage = useCallback((page: number) => {
    setPagination(prev => ({ ...prev, page: Math.max(1, page) }))
  }, [])

  const nextPage = useCallback(() => {
    setPagination(prev => ({
      ...prev,
      page: Math.min(prev.page + 1, Math.ceil(prev.total / prev.pageSize)),
    }))
  }, [])

  const prevPage = useCallback(() => {
    setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))
  }, [])

  const setTotal = useCallback((total: number) => {
    setPagination(prev => ({ ...prev, total, page: 1 }))
  }, [])

  const offset = useMemo(() => (pagination.page - 1) * pagination.pageSize, [pagination])

  return {
    ...pagination,
    goToPage,
    nextPage,
    prevPage,
    setTotal,
    offset,
    pageCount: Math.ceil(pagination.total / pagination.pageSize),
  }
}

/**
 * Streaming data listener for real-time updates
 */
export function useStreamingData<T>(url: string, options?: { refreshInterval?: number }) {
  const [data, setData] = useState<T | null>(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const startStreaming = useCallback(() => {
    setIsStreaming(true)
    const interval = setInterval(async () => {
      try {
        const result = await optimizedFetch(url, { cache: false })
        setData(result)
      } catch (err) {
        console.error('[useStreamingData] Error:', err)
      }
    }, options?.refreshInterval || 5000)

    intervalRef.current = interval
  }, [url, options?.refreshInterval])

  const stopStreaming = useCallback(() => {
    setIsStreaming(false)
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [])

  return { data, isStreaming, startStreaming, stopStreaming }
}
