/**
 * Consolidated Hooks & Utilities
 * Removes duplicate state management and consolidates common patterns
 * 
 * This file consolidates frequently-used patterns to reduce bundle size
 * and improve application responsiveness
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * Consolidated hook for module data fetching with caching
 * Replaces multiple duplicate fetch hooks across components
 */
export function useModuleData<T>(
  tableName: string,
  options?: {
    filters?: Array<{ column: string; value: any }>
    limit?: number
    orderBy?: { column: string; ascending?: boolean }
    select?: string
    cacheTime?: number // in seconds
  }
) {
  const supabase = createClient()
  const [data, setData] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const cacheRef = useRef<{ data: T[]; timestamp: number } | null>(null)

  const fetchData = useCallback(async () => {
    // Check cache first
    if (cacheRef.current) {
      const cacheAge = (Date.now() - cacheRef.current.timestamp) / 1000
      if (cacheAge < (options?.cacheTime ?? 60)) {
        setData(cacheRef.current.data)
        setLoading(false)
        return
      }
    }

    setLoading(true)
    try {
      let query = supabase.from(tableName).select(options?.select || '*')

      // Apply filters
      if (options?.filters) {
        for (const filter of options.filters) {
          query = query.eq(filter.column, filter.value)
        }
      }

      // Apply ordering
      if (options?.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? true,
        })
      }

      // Apply limit
      if (options?.limit) {
        query = query.limit(options.limit)
      }

      const { data: result, error: err } = await query

      if (err) throw err

      setData(result as T[])
      cacheRef.current = {
        data: result as T[],
        timestamp: Date.now(),
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch data'))
    } finally {
      setLoading(false)
    }
  }, [supabase, tableName, options])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  return { data, loading, error, refetch: fetchData }
}

/**
 * Consolidated hook for tracking data changes across components
 * Replaces multiple useState + useEffect patterns
 */
export function useTrackedState<T>(initialValue: T, onChange?: (value: T) => void) {
  const [value, setValue] = useState<T>(initialValue)
  const previousRef = useRef<T>(initialValue)

  const updateValue = useCallback(
    (newValue: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const updated = typeof newValue === 'function' ? (newValue as (prev: T) => T)(prev) : newValue
        previousRef.current = prev
        onChange?.(updated)
        return updated
      })
    },
    [onChange]
  )

  return {
    value,
    setValue: updateValue,
    previous: previousRef.current,
  }
}

/**
 * Consolidated hook for form validation
 * Replaces scattered validation logic across multiple components
 */
export function useFormValidation<T extends Record<string, any>>(
  initialValues: T,
  validators?: Partial<Record<keyof T, (value: any) => string | null>>
) {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({})
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({})

  const validate = useCallback(
    (fieldName: keyof T, value: any) => {
      const validator = validators?.[fieldName]
      if (!validator) return null
      const error = validator(value)
      return error
    },
    [validators]
  )

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target
    const fieldValue = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value

    setValues((prev) => ({
      ...prev,
      [name]: fieldValue,
    }))

    const error = validate(name as keyof T, fieldValue)
    setErrors((prev) => ({
      ...prev,
      [name]: error,
    }))
  }, [validate])

  const handleBlur = useCallback((e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name } = e.target
    setTouched((prev) => ({
      ...prev,
      [name]: true,
    }))
  }, [])

  const validateForm = useCallback(() => {
    const newErrors: Partial<Record<keyof T, string>> = {}
    let isValid = true

    for (const fieldName in validators) {
      const error = validate(fieldName as keyof T, values[fieldName as keyof T])
      if (error) {
        newErrors[fieldName as keyof T] = error
        isValid = false
      }
    }

    setErrors(newErrors)
    return isValid
  }, [validators, values, validate])

  const reset = useCallback(() => {
    setValues(initialValues)
    setErrors({})
    setTouched({})
  }, [initialValues])

  return {
    values,
    setValues,
    errors,
    touched,
    handleChange,
    handleBlur,
    validateForm,
    reset,
  }
}

/**
 * Consolidated hook for pagination
 * Replaces duplicate pagination logic across tables/lists
 */
export function usePagination<T>(items: T[], itemsPerPage: number = 10) {
  const [currentPage, setCurrentPage] = useState(1)

  const totalPages = Math.ceil(items.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const currentItems = items.slice(startIndex, endIndex)

  const goToPage = useCallback(
    (page: number) => {
      const pageNum = Math.max(1, Math.min(page, totalPages))
      setCurrentPage(pageNum)
    },
    [totalPages]
  )

  return {
    currentPage,
    totalPages,
    currentItems,
    goToPage,
    nextPage: () => goToPage(currentPage + 1),
    prevPage: () => goToPage(currentPage - 1),
  }
}

/**
 * Consolidated hook for debounced search
 * Replaces scattered debounce implementations
 */
export function useDebouncedSearch<T>(
  items: T[],
  searchFields: (keyof T)[],
  debounceMs: number = 300
) {
  const [searchTerm, setSearchTerm] = useState('')
  const [results, setResults] = useState<T[]>(items)
  const debounceTimerRef = useRef<NodeJS.Timeout>()

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    debounceTimerRef.current = setTimeout(() => {
      const filtered = items.filter((item) =>
        searchFields.some((field) => {
          const value = item[field]
          return String(value).toLowerCase().includes(searchTerm.toLowerCase())
        })
      )
      setResults(filtered)
    }, debounceMs)

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [searchTerm, items, searchFields, debounceMs])

  return {
    searchTerm,
    setSearchTerm,
    results,
  }
}

/**
 * Consolidated hook for API error handling
 * Replaces scattered try-catch patterns
 */
export function useAPICall<T>(asyncFn: () => Promise<T>, dependencies: any[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const execute = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await asyncFn()
      setData(result)
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An error occurred'
      setError(message)
      console.error('[v0] API call error:', message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [asyncFn])

  useEffect(() => {
    execute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies)

  return { data, loading, error, execute }
}

/**
 * Consolidated hook for local storage persistence
 * Replaces scattered localStorage usage patterns
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
      return item ? JSON.parse(item) : initialValue
    } catch {
      return initialValue
    }
  })

  const setValue = useCallback(
    (value: T | ((val: T) => T)) => {
      try {
        const valueToStore = value instanceof Function ? value(storedValue) : value
        setStoredValue(valueToStore)
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(key, JSON.stringify(valueToStore))
        }
      } catch {
        console.error('[v0] Failed to save to localStorage')
      }
    },
    [key, storedValue]
  )

  return [storedValue, setValue] as const
}
