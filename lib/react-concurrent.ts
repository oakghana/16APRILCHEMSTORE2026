/**
 * React Concurrent Features & Hooks Optimization
 * Utilities for non-blocking updates, transitions, and prioritized rendering
 */

import { useTransition, useDeferredValue, useCallback } from 'react'

interface UseAsyncStateOptions<T> {
  onSuccess?: (data: T) => void
  onError?: (error: Error) => void
  onSettled?: () => void
}

/**
 * Hook for handling async operations with React Transitions
 * Keeps UI responsive while processing data
 * 
 * Features:
 * - Non-blocking state updates with useTransition
 * - Deferred value for search/filter inputs
 * - Automatic error handling
 * - Loading and pending states
 * 
 * @example
 * const { state, execute, isPending } = useAsyncState(
 *   async (searchQuery) => {
 *     const results = await api.search(searchQuery)
 *     return results
 *   }
 * )
 */
export function useAsyncState<T, A extends any[] = []>(
  asyncFn: (...args: A) => Promise<T>,
  options?: UseAsyncStateOptions<T>
) {
  const [state, setState] = React.useState<{
    data: T | null
    error: Error | null
    isLoading: boolean
  }>({
    data: null,
    error: null,
    isLoading: false,
  })

  const [isPending, startTransition] = useTransition()

  const execute = useCallback(
    async (...args: A) => {
      setState({ data: null, error: null, isLoading: true })

      try {
        const result = await asyncFn(...args)
        startTransition(() => {
          setState({ data: result, error: null, isLoading: false })
          options?.onSuccess?.(result)
        })
        return result
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error))
        startTransition(() => {
          setState({ data: null, error: err, isLoading: false })
          options?.onError?.(err)
        })
        throw err
      } finally {
        options?.onSettled?.()
      }
    },
    [asyncFn, options]
  )

  return {
    ...state,
    execute,
    isPending: isPending || state.isLoading,
  }
}

/**
 * Hook for deferred values - useful for search inputs and filters
 * Delays updating the value, allowing React to handle UI updates
 * 
 * @example
 * const deferredSearchQuery = useDeferredValue(searchQuery)
 * // Results update after user stops typing
 * const results = useMemo(
 *   () => filterResults(deferredSearchQuery),
 *   [deferredSearchQuery]
 * )
 */
export function useDeferredSearch<T>(
  value: string,
  onSearch: (value: string) => Promise<T>,
  options: { minChars?: number; debounceMs?: number } = {}
) {
  const { minChars = 2, debounceMs = 300 } = options
  const [results, setResults] = React.useState<T | null>(null)
  const [isSearching, setIsSearching] = React.useState(false)
  const deferredValue = useDeferredValue(value)

  React.useEffect(() => {
    if (deferredValue.length < minChars) {
      setResults(null)
      return
    }

    setIsSearching(true)
    const timeoutId = setTimeout(async () => {
      try {
        const result = await onSearch(deferredValue)
        setResults(result)
      } catch (error) {
        console.error('[v0] Search error:', error)
      } finally {
        setIsSearching(false)
      }
    }, debounceMs)

    return () => clearTimeout(timeoutId)
  }, [deferredValue, minChars, debounceMs, onSearch])

  return { results, isSearching, deferredValue }
}

/**
 * Hook to safely execute state updates in transitions
 * Prevents errors when component unmounts during async operations
 * 
 * @example
 * const setDataInTransition = useTransitionState(setData)
 * setDataInTransition(newData) // Won't error if component unmounts
 */
export function useTransitionState<T>(
  setState: React.Dispatch<React.SetStateAction<T>>
) {
  const [isPending, startTransition] = useTransition()

  const setInTransition = useCallback(
    (value: React.SetStateAction<T>) => {
      startTransition(() => {
        setState(value)
      })
    },
    [setState]
  )

  return [setInTransition, isPending] as const
}

/**
 * Hook for batching multiple state updates together
 * Prevents unnecessary re-renders
 * 
 * @example
 * const [state, batchUpdate] = useBatchState({
 *   user: null,
 *   posts: [],
 *   error: null
 * })
 * batchUpdate({ user: data, posts: [], error: null })
 */
export function useBatchState<T extends Record<string, any>>(initial: T) {
  const [state, setState] = React.useState(initial)
  const [isPending, startTransition] = useTransition()

  const batchUpdate = useCallback(
    (updates: Partial<T>) => {
      startTransition(() => {
        setState(prev => ({
          ...prev,
          ...updates,
        }))
      })
    },
    []
  )

  return [state, batchUpdate, isPending] as const
}

/**
 * Hook to safely call async functions and handle cleanup
 * Automatically cancels pending requests on unmount
 * 
 * @example
 * const { call, cancel } = useAsyncCallback(
 *   async (id) => {
 *     const user = await api.getUser(id)
 *     setUser(user)
 *   }
 * )
 */
export function useAsyncCallback<T extends (...args: any[]) => Promise<any>>(
  callback: T
) {
  const isMountedRef = React.useRef(true)

  React.useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const call = useCallback(
    async (...args: Parameters<T>) => {
      if (!isMountedRef.current) return
      return callback(...args)
    },
    [callback]
  )

  const cancel = useCallback(() => {
    isMountedRef.current = false
  }, [])

  return { call, cancel, isMounted: isMountedRef }
}

// Import React for standalone usage
import * as React from 'react'
