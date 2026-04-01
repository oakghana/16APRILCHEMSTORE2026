import { useState, useCallback, useRef } from 'react'

/**
 * Hook for managing async loading states with retry logic
 */
export function useLoading<T>(
  asyncFn: () => Promise<T>,
  options = { retries: 3, retryDelay: 1000 }
) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [data, setData] = useState<T | null>(null)
  const retryCountRef = useRef(0)

  const execute = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await asyncFn()
      setData(result)
      retryCountRef.current = 0
      return result
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      setError(error)

      if (retryCountRef.current < options.retries) {
        retryCountRef.current++
        await new Promise((resolve) => setTimeout(resolve, options.retryDelay))
        return execute()
      }

      throw error
    } finally {
      setIsLoading(false)
    }
  }, [asyncFn, options])

  const retry = useCallback(() => {
    retryCountRef.current = 0
    return execute()
  }, [execute])

  return {
    isLoading,
    error,
    data,
    execute,
    retry,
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
 * Hook for managing debounced search/filter state
 */
export function useDebouncedState<T>(
  initialValue: T,
  delay: number = 300
) {
  const [value, setValue] = useState(initialValue)
  const [debouncedValue, setDebouncedValue] = useState(initialValue)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

  const setValueDebounced = useCallback(
    (newValue: T) => {
      setValue(newValue)

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      timeoutRef.current = setTimeout(() => {
        setDebouncedValue(newValue)
      }, delay)
    },
    [delay]
  )

  return { value, debouncedValue, setValueDebounced, setValue }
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
