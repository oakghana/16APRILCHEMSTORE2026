/**
 * Utility functions for table operations
 */

/**
 * Smart sort function that handles different data types
 */
export function smartSort<T>(
  data: T[],
  key: keyof T,
  direction: 'asc' | 'desc' = 'asc'
): T[] {
  const sorted = [...data]

  sorted.sort((a, b) => {
    const aVal = a[key]
    const bVal = b[key]

    // Handle null/undefined
    if (aVal == null && bVal == null) return 0
    if (aVal == null) return 1
    if (bVal == null) return -1

    // Number comparison
    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return direction === 'asc' ? aVal - bVal : bVal - aVal
    }

    // Date comparison
    if (aVal instanceof Date && bVal instanceof Date) {
      return direction === 'asc'
        ? aVal.getTime() - bVal.getTime()
        : bVal.getTime() - aVal.getTime()
    }

    // Boolean comparison
    if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
      return direction === 'asc'
        ? Number(aVal) - Number(bVal)
        : Number(bVal) - Number(aVal)
    }

    // String comparison
    const aStr = String(aVal).toLowerCase()
    const bStr = String(bVal).toLowerCase()
    return direction === 'asc'
      ? aStr.localeCompare(bStr)
      : bStr.localeCompare(aStr)
  })

  return sorted
}

/**
 * Filter data with multiple search terms across fields
 */
export function filterBySearch<T extends Record<string, any>>(
  data: T[],
  searchTerm: string,
  searchFields: (keyof T)[]
): T[] {
  if (!searchTerm) return data

  const lowerSearch = searchTerm.toLowerCase()

  return data.filter((row) =>
    searchFields.some((field) => {
      const value = row[field]
      if (value == null) return false
      return String(value).toLowerCase().includes(lowerSearch)
    })
  )
}

/**
 * Apply multiple filters to data
 */
export function applyFilters<T extends Record<string, any>>(
  data: T[],
  filters: Record<string, (value: any) => boolean>
): T[] {
  return data.filter((row) =>
    Object.entries(filters).every(([key, predicate]) => predicate(row[key as keyof T]))
  )
}

/**
 * Export table data to CSV
 */
export function exportToCSV<T extends Record<string, any>>(
  data: T[],
  columns: { key: keyof T; label: string }[],
  filename: string = 'export.csv'
): void {
  const headers = columns.map((c) => c.label).join(',')
  const rows = data.map((row) =>
    columns
      .map((col) => {
        const value = row[col.key]
        // Escape quotes and wrap in quotes if contains comma
        const str = String(value || '')
        return str.includes(',') ? `"${str.replace(/"/g, '""')}"` : str
      })
      .join(',')
  )

  const csv = [headers, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)

  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  URL.revokeObjectURL(url)
}

/**
 * Export table data to JSON
 */
export function exportToJSON<T>(
  data: T[],
  filename: string = 'export.json'
): void {
  const json = JSON.stringify(data, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)

  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  URL.revokeObjectURL(url)
}

/**
 * Group table data by a key
 */
export function groupBy<T extends Record<string, any>>(
  data: T[],
  key: keyof T
): Record<string, T[]> {
  return data.reduce(
    (acc, item) => {
      const groupKey = String(item[key])
      if (!acc[groupKey]) {
        acc[groupKey] = []
      }
      acc[groupKey].push(item)
      return acc
    },
    {} as Record<string, T[]>
  )
}

/**
 * Generate row selection object for batch operations
 */
export function getSelectedData<T extends Record<string, any>>(
  data: T[],
  selectedIndices: Set<number>
): T[] {
  return Array.from(selectedIndices)
    .map((idx) => data[idx])
    .filter(Boolean)
}

/**
 * Debounce utility for search/filter operations
 */
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delay: number = 300
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout

  return function (...args: Parameters<T>) {
    clearTimeout(timeoutId)
    timeoutId = setTimeout(() => fn(...args), delay)
  }
}

/**
 * Throttle utility for frequent operations
 */
export function throttle<T extends (...args: any[]) => any>(
  fn: T,
  limit: number = 300
): (...args: Parameters<T>) => void {
  let inThrottle: boolean

  return function (...args: Parameters<T>) {
    if (!inThrottle) {
      fn(...args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

/**
 * Pagination utility
 */
export function paginate<T>(
  data: T[],
  page: number,
  pageSize: number
): {
  data: T[]
  totalPages: number
  currentPage: number
  hasNextPage: boolean
  hasPreviousPage: boolean
} {
  const totalPages = Math.ceil(data.length / pageSize)
  const start = (page - 1) * pageSize
  const end = start + pageSize

  return {
    data: data.slice(start, end),
    totalPages,
    currentPage: page,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  }
}

/**
 * Calculate statistics for numeric columns
 */
export function calculateStats<T extends Record<string, any>>(
  data: T[],
  key: keyof T
): {
  sum: number
  average: number
  min: number
  max: number
  count: number
} {
  const values = data
    .map((item) => item[key])
    .filter((v): v is number => typeof v === 'number')

  if (values.length === 0) {
    return { sum: 0, average: 0, min: 0, max: 0, count: 0 }
  }

  const sum = values.reduce((a, b) => a + b, 0)
  const average = sum / values.length
  const min = Math.min(...values)
  const max = Math.max(...values)

  return {
    sum,
    average,
    min,
    max,
    count: values.length,
  }
}
