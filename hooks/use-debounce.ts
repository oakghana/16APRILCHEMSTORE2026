import { useState, useEffect } from 'react'

/**
 * Hook to debounce a value with configurable delay
 * Useful for search inputs, filter operations, and other expensive operations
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
 * Hook to debounce a callback function
 * Returns a stable function reference that debounces calls
 */
export function useDebouncedCallback<Args extends any[]>(
  callback: (...args: Args) => void | Promise<void>,
  delayMs: number = 300
): (...args: Args) => void {
  const [timeoutId, setTimeoutId] = useState<NodeJS.Timeout | null>(null)

  const debouncedCallback = (...args: Args) => {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }

    const newTimeoutId = setTimeout(() => {
      callback(...args)
    }, delayMs)

    setTimeoutId(newTimeoutId)
  }

  return debouncedCallback
}
