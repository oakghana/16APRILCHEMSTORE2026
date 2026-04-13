import { useEffect, useMemo, useState } from "react"

export function usePagination<T>(items: T[], options?: { defaultPageSize?: number }) {
  const defaultPageSize = options?.defaultPageSize ?? 10
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)

  useEffect(() => {
    setCurrentPage(1)
  }, [items, pageSize])

  const totalItems = items.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const startIndex = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize, totalItems)

  const paginatedItems = useMemo(() => items.slice(startIndex, endIndex), [items, startIndex, endIndex])

  return {
    currentPage: safeCurrentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    paginatedItems,
  }
}