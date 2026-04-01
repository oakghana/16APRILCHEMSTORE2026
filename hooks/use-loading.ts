import { useState, useCallback, useRef, useEffect } from 'react'
import { toast } from '@/lib/unified-toast-system'

/**
 * Hook for managing async loading states with retry logic and toast feedback
 */
export function useLoading<T>(
  asyncFn?: () => Promise<T>,
  options = { retries: 3, retryDelay: 1000, showToasts: true }
) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [data, setData] = useState<T | null>(null)
  const retryCountRef = useRef(0)
  const lastFunctionRef = useRef(asyncFn)

  useEffect(() => {
    lastFunctionRef.current = asyncFn
  }, [asyncFn])

  const execute = useCallback(async (fn?: () => Promise<T>) => {
    const fnToExecute = fn || lastFunctionRef.current
    if (!fnToExecute) {
      console.error('No async function provided to useLoading')
      return null
    }

    setIsLoading(true)
    setError(null)

    try {
      const result = await fnToExecute()
      setData(result)
      retryCountRef.current = 0
      if (options.showToasts) {
        toast.success('Operation completed successfully')
      }
      return result
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      setError(error)

      if (retryCountRef.current < options.retries) {
        retryCountRef.current++
        if (options.showToasts) {
          toast.info(`Retrying... (${retryCountRef.current}/${options.retries})`)
        }
        await new Promise((resolve) => setTimeout(resolve, options.retryDelay))
        return execute(fnToExecute)
      }

      if (options.showToasts) {
        toast.error(error.message || 'Operation failed')
      }
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [options])

  const retry = useCallback(() => {
    retryCountRef.current = 0
    return execute()
  }, [execute])

  const reset = useCallback(() => {
    setIsLoading(false)
    setError(null)
    setData(null)
    retryCountRef.current = 0
  }, [])

  return {
    isLoading,
    error,
    data,
    execute,
    retry,
    reset,
  }
}

/**
 * Hook for managing multiple loading states
 */
export function useMultipleLoading() {
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({})

  const setLoading = useCallback((key: string, isLoading: boolean) => {
    setLoadingStates((prev) => ({
      ...prev,
      [key]: isLoading,
    }))
  }, [])

  const isLoading = (key: string) => loadingStates[key] || false

  const anyLoading = Object.values(loadingStates).some(Boolean)

  return {
    setLoading,
    isLoading,
    anyLoading,
    loadingStates,
  }
}

/**
 * Hook for debounced async operations (search, filter, etc.)
 */
export function useDebouncedAsync<T = any>(
  asyncFn: (value: string) => Promise<T>,
  delay: number = 300
) {
  const [searchTerm, setSearchTerm] = useState('')
  const { isLoading, data, error, execute } = useLoading<T>(undefined, { showToasts: false })
  const timeoutRef = useRef<NodeJS.Timeout>()

  const debouncedSearch = useCallback(
    (value: string) => {
      setSearchTerm(value)

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      timeoutRef.current = setTimeout(() => {
        if (value.trim()) {
          execute(() => asyncFn(value))
        }
      }, delay)
    },
    [asyncFn, execute, delay]
  )

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  return {
    searchTerm,
    setSearchTerm: debouncedSearch,
    isLoading,
    data,
    error,
  }
}

/**
 * Hook for managing table state (sort, filter, pagination)
 */
export function useTableState<T extends Record<string, any>>(initialData: T[]) {
  const [data] = useState(initialData)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortConfig, setSortConfig] = useState<{
    key: keyof T
    direction: 'asc' | 'desc'
  } | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const handleSort = useCallback((key: keyof T) => {
    setSortConfig((prev) => {
      if (prev?.key === key) {
        return {
          key,
          direction: prev.direction === 'asc' ? 'desc' : 'asc',
        }
      }
      return { key, direction: 'asc' }
    })
    setCurrentPage(1)
  }, [])

  const handleSearch = useCallback((term: string) => {
    setSearchTerm(term)
    setCurrentPage(1)
  }, [])

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page)
  }, [])

  const handlePageSizeChange = useCallback((size: number) => {
    setPageSize(size)
    setCurrentPage(1)
  }, [])

  return {
    data,
    searchTerm,
    sortConfig,
    currentPage,
    pageSize,
    handleSort,
    handleSearch,
    handlePageChange,
    handlePageSizeChange,
  }
}

/**
 * Hook for managing modal/dialog open state
 */
export function useDialog(initialOpen: boolean = false) {
  const [isOpen, setIsOpen] = useState(initialOpen)

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen((prev) => !prev), [])

  return { isOpen, open, close, toggle }
}
