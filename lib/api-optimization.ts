/**
 * API Request Optimization Utilities
 * Provides debouncing, batching, request deduplication, and exponential backoff
 */

interface DebouncedFunction<T extends (...args: any[]) => any> {
  (...args: Parameters<T>): Promise<ReturnType<T>>
  cancel: () => void
}

/**
 * Debounce function calls to prevent excessive API requests
 * Useful for search, autocomplete, form validation
 * 
 * @example
 * const debouncedSearch = debounce(async (query) => {
 *   const results = await api.search(query)
 *   return results
 * }, 300)
 */
export function debounce<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  delay: number
): DebouncedFunction<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  const debounced = (...args: Parameters<T>) => {
    return new Promise((resolve, reject) => {
      if (timeoutId) clearTimeout(timeoutId)

      timeoutId = setTimeout(async () => {
        try {
          const result = await fn(...args)
          resolve(result)
        } catch (error) {
          reject(error)
        }
      }, delay)
    })
  }

  debounced.cancel = () => {
    if (timeoutId) clearTimeout(timeoutId)
  }

  return debounced as DebouncedFunction<T>
}

interface BatchRequest<T = any> {
  id: string
  fn: () => Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}

/**
 * Batch multiple async operations together
 * Useful for grouping API calls to reduce network requests
 * 
 * @example
 * const batcher = createBatcher(async (requests) => {
 *   return Promise.all(requests.map(r => r.fn()))
 * }, 10) // batch size 10
 */
export function createBatcher<T = any>(
  batchFn: (requests: BatchRequest<T>[]) => Promise<T[]>,
  batchSize: number = 10,
  maxDelay: number = 50
) {
  let batch: BatchRequest<T>[] = []
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  const processBatch = async () => {
    if (batch.length === 0) return

    const currentBatch = batch
    batch = []
    if (timeoutId) clearTimeout(timeoutId)

    try {
      const results = await batchFn(currentBatch)
      currentBatch.forEach((req, idx) => {
        if (idx < results.length) {
          req.resolve(results[idx])
        } else {
          req.reject(new Error('Batch result missing'))
        }
      })
    } catch (error) {
      currentBatch.forEach(req => {
        req.reject(error instanceof Error ? error : new Error(String(error)))
      })
    }
  }

  return function add<R extends T>(fn: () => Promise<R>, id?: string): Promise<R> {
    return new Promise((resolve, reject) => {
      batch.push({
        id: id || `req-${Date.now()}-${Math.random()}`,
        fn: fn as () => Promise<T>,
        resolve: resolve as (value: T) => void,
        reject,
      })

      // Process immediately if batch is full
      if (batch.length >= batchSize) {
        if (timeoutId) clearTimeout(timeoutId)
        processBatch()
      } else if (!timeoutId) {
        // Schedule processing after max delay
        timeoutId = setTimeout(processBatch, maxDelay)
      }
    })
  }
}

interface RetryOptions {
  maxAttempts?: number
  initialDelay?: number
  maxDelay?: number
  backoffMultiplier?: number
}

/**
 * Retry failed API calls with exponential backoff
 * Prevents overwhelming the server on temporary failures
 * 
 * @example
 * const data = await retryWithBackoff(
 *   () => api.fetchData(),
 *   { maxAttempts: 3, initialDelay: 100, maxDelay: 5000 }
 * )
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    initialDelay = 100,
    maxDelay = 5000,
    backoffMultiplier = 2,
  } = options

  let lastError: Error | null = null

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))

      // Don't retry on last attempt
      if (attempt === maxAttempts - 1) break

      // Calculate exponential backoff
      const delay = Math.min(
        initialDelay * Math.pow(backoffMultiplier, attempt),
        maxDelay
      )

      // Add jitter to prevent thundering herd
      const jitterDelay = delay * (0.8 + Math.random() * 0.4)

      await new Promise(resolve => setTimeout(resolve, jitterDelay))
    }
  }

  throw lastError || new Error('All retry attempts failed')
}

interface RequestCacheEntry<T> {
  data: T
  timestamp: number
  ttl: number
}

/**
 * Request cache with TTL (time-to-live)
 * Prevents duplicate requests within a time window
 * 
 * @example
 * const cache = new RequestCache<any>(60000) // 1 minute TTL
 * const data = await cache.get('user-123', () => api.getUser(123))
 */
export class RequestCache<T = any> {
  private cache: Map<string, RequestCacheEntry<T>> = new Map()
  private inFlightRequests: Map<string, Promise<T>> = new Map()
  private defaultTTL: number

  constructor(defaultTTL: number = 60000) {
    this.defaultTTL = defaultTTL
  }

  async get(key: string, fetcher: () => Promise<T>, ttl?: number): Promise<T> {
    // Return cached data if still valid
    const cached = this.cache.get(key)
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      return cached.data
    }

    // Return in-flight request if exists (deduplication)
    if (this.inFlightRequests.has(key)) {
      return this.inFlightRequests.get(key)!
    }

    // Fetch new data
    const promise = fetcher()
      .then(data => {
        this.cache.set(key, {
          data,
          timestamp: Date.now(),
          ttl: ttl || this.defaultTTL,
        })
        this.inFlightRequests.delete(key)
        return data
      })
      .catch(error => {
        this.inFlightRequests.delete(key)
        throw error
      })

    this.inFlightRequests.set(key, promise)
    return promise
  }

  invalidate(key?: string) {
    if (key) {
      this.cache.delete(key)
      this.inFlightRequests.delete(key)
    } else {
      this.cache.clear()
      this.inFlightRequests.clear()
    }
  }

  size() {
    return this.cache.size + this.inFlightRequests.size
  }
}

/**
 * Throttle function calls to limit execution frequency
 * Similar to debounce but executes at intervals
 * 
 * @example
 * const throttledScroll = throttle(() => {
 *   // handle scroll
 * }, 1000)
 */
export function throttle<T extends (...args: any[]) => any>(
  fn: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean
  return function (this: any, ...args: Parameters<T>) {
    if (!inThrottle) {
      fn.apply(this, args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}
