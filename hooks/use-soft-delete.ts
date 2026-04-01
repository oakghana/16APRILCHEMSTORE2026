import { useState, useCallback } from "react"
import { softDeleteRecord, restoreRecord } from "@/lib/soft-delete-utils"

interface UseSoftDeleteOptions {
  onSuccess?: (data: any) => void
  onError?: (error: string) => void
  reason?: string
}

interface UseSoftDeleteReturn {
  isDeleting: boolean
  isRestoring: boolean
  error: string | null
  softDelete: (tableName: string, recordId: string | number) => Promise<boolean>
  restore: (tableName: string, recordId: string | number) => Promise<boolean>
  clearError: () => void
}

/**
 * Hook for handling soft delete operations in React components
 * Provides loading states and error handling
 */
export function useSoftDelete(options?: UseSoftDeleteOptions): UseSoftDeleteReturn {
  const [isDeleting, setIsDeleting] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const softDelete = useCallback(
    async (tableName: string, recordId: string | number) => {
      try {
        setIsDeleting(true)
        setError(null)

        const result = await softDeleteRecord({
          tableName,
          recordId,
          reason: options?.reason,
        })

        if (result.success) {
          options?.onSuccess?.(result.data)
          return true
        } else {
          const errorMsg = result.error || "Failed to delete record"
          setError(errorMsg)
          options?.onError?.(errorMsg)
          return false
        }
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "Unknown error"
        setError(errorMsg)
        options?.onError?.(errorMsg)
        return false
      } finally {
        setIsDeleting(false)
      }
    },
    [options]
  )

  const restore = useCallback(
    async (tableName: string, recordId: string | number) => {
      try {
        setIsRestoring(true)
        setError(null)

        const result = await restoreRecord({
          tableName,
          recordId,
        })

        if (result.success) {
          options?.onSuccess?.(result.data)
          return true
        } else {
          const errorMsg = result.error || "Failed to restore record"
          setError(errorMsg)
          options?.onError?.(errorMsg)
          return false
        }
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "Unknown error"
        setError(errorMsg)
        options?.onError?.(errorMsg)
        return false
      } finally {
        setIsRestoring(false)
      }
    },
    [options]
  )

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  return {
    isDeleting,
    isRestoring,
    error,
    softDelete,
    restore,
    clearError,
  }
}
