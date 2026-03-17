"use client"

import { useCallback, useState } from "react"
import { toast } from "sonner"

/**
 * Hook for handling common data loading and error states
 * Useful for reducing boilerplate in components
 */
export function useModuleState<T>(initialData?: T) {
  const [data, setData] = useState<T | null>(initialData || null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const execute = useCallback(
    async (asyncFn: () => Promise<T>) => {
      try {
        setLoading(true)
        setError(null)
        const result = await asyncFn()
        setData(result)
        return result
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "An error occurred"
        setError(errorMsg)
        toast.error(errorMsg)
        throw err
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const reset = useCallback(() => {
    setData(initialData || null)
    setLoading(false)
    setError(null)
  }, [initialData])

  return { data, loading, error, execute, setData, reset }
}

/**
 * Hook for handling form submission with loading and error states
 */
export function useFormSubmit(onSubmit: (data: any) => Promise<void>) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = useCallback(
    async (data: any) => {
      try {
        setLoading(true)
        setError(null)
        await onSubmit(data)
        toast.success("Success!")
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "An error occurred"
        setError(errorMsg)
        toast.error(errorMsg)
      } finally {
        setLoading(false)
      }
    },
    [onSubmit]
  )

  return { loading, error, handleSubmit }
}

/**
 * Hook for pagination
 */
export function usePagination(items: any[], itemsPerPage: number = 10) {
  const [currentPage, setCurrentPage] = useState(1)

  const totalPages = Math.ceil(items.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const currentItems = items.slice(startIndex, endIndex)

  const goToPage = useCallback((page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)))
  }, [totalPages])

  return {
    currentPage,
    totalPages,
    currentItems,
    goToPage,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1,
  }
}
