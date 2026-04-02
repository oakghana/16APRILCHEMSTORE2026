import { SupabaseClient } from '@supabase/supabase-js'

/**
 * Fetches all records from a table in chunks to avoid Supabase's 1000 row limit
 * @param supabase - Supabase client instance
 * @param tableName - Name of the table to fetch from
 * @param pageSize - Number of records per page (default 1000)
 * @param filters - Optional filters to apply to the query
 * @returns Array of all records
 */
export async function fetchAllRecords(
  supabase: SupabaseClient,
  tableName: string,
  select: string = '*',
  pageSize: number = 1000,
  filters?: { column: string; value: any; operator?: 'eq' | 'gte' | 'lte' | 'gt' | 'lt' }[]
) {
  const allRecords: any[] = []
  let page = 0
  let hasMore = true

  while (hasMore) {
    try {
      const from = page * pageSize
      const to = from + pageSize - 1

      let query = supabase.from(tableName).select(select, { count: 'exact' }).range(from, to)

      // Apply filters if provided
      if (filters && filters.length > 0) {
        for (const filter of filters) {
          const operator = filter.operator || 'eq'
          switch (operator) {
            case 'eq':
              query = query.eq(filter.column, filter.value)
              break
            case 'gte':
              query = query.gte(filter.column, filter.value)
              break
            case 'lte':
              query = query.lte(filter.column, filter.value)
              break
            case 'gt':
              query = query.gt(filter.column, filter.value)
              break
            case 'lt':
              query = query.lt(filter.column, filter.value)
              break
          }
        }
      }

      const { data, error, count } = await query

      if (error) {
        console.error(`Error fetching page ${page} from ${tableName}:`, error)
        break
      }

      if (!data || data.length === 0) {
        hasMore = false
        break
      }

      allRecords.push(...data)

      // Check if we've fetched all records
      if (data.length < pageSize || (count && allRecords.length >= count)) {
        hasMore = false
      }

      page++
    } catch (error) {
      console.error(`Unexpected error on page ${page}:`, error)
      break
    }
  }

  return allRecords
}

/**
 * Exports data to CSV format with optional serial grouping
 * @param data - Array of records to export
 * @param columns - Column names to include in export
 * @param filename - Name of the file to download
 * @param serialColumn - Optional column name to use for grouping (groups all entries with same serial)
 */
export function exportToCSV(data: any[], columns: string[], filename: string = 'export.csv', serialColumn?: string) {
  if (data.length === 0) {
    console.warn('No data to export')
    return
  }

  // Group data by serial if specified
  let exportData = data
  if (serialColumn && data.length > 0) {
    // Check if serialColumn exists in data
    if (serialColumn in data[0]) {
      const grouped = data.reduce((acc: { [key: string]: any[] }, item: any) => {
        const serial = item[serialColumn]
        if (!acc[serial]) {
          acc[serial] = []
        }
        acc[serial].push(item)
        return acc
      }, {})

      // Flatten grouped data back to array (maintains grouping in sequential order)
      exportData = Object.values(grouped).flat()
    }
  }

  // Create CSV header
  const header = columns.join(',')

  // Create CSV rows
  const rows = exportData.map((row) =>
    columns
      .map((col) => {
        const value = row[col]
        // Handle special characters in CSV
        if (value === null || value === undefined) return ''
        if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
          return `"${value.replace(/"/g, '""')}"`
        }
        return value
      })
      .join(',')
  )

  const csv = [header, ...rows].join('\n')

  // Create blob and download
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  downloadFile(blob, filename)
}

/**
 * Exports data to Excel format (using CSV format but with xlsx extension)
 * Note: For true Excel export, consider using a library like xlsx
 * @param data - Array of records to export
 * @param columns - Column names to include in export
 * @param filename - Name of the file to download
 * @param serialColumn - Optional column name to use for grouping (groups all entries with same serial)
 */
export function exportToExcel(data: any[], columns: string[], filename: string = 'export.xlsx', serialColumn?: string) {
  if (data.length === 0) {
    console.warn('No data to export')
    return
  }

  // Group data by serial if specified
  let exportData = data
  if (serialColumn && data.length > 0) {
    if (serialColumn in data[0]) {
      const grouped = data.reduce((acc: { [key: string]: any[] }, item: any) => {
        const serial = item[serialColumn]
        if (!acc[serial]) {
          acc[serial] = []
        }
        acc[serial].push(item)
        return acc
      }, {})

      // Flatten grouped data back to array (maintains grouping in sequential order)
      exportData = Object.values(grouped).flat()
    }
  }

  // Create CSV-formatted data for Excel
  const header = columns.join('\t')
  const rows = exportData.map((row) =>
    columns
      .map((col) => {
        const value = row[col]
        return value === null || value === undefined ? '' : value
      })
      .join('\t')
  )

  const tsv = [header, ...rows].join('\n')

  // Create blob and download
  const blob = new Blob([tsv], { type: 'application/vnd.ms-excel;charset=utf-8;' })
  downloadFile(blob, filename)
}

/**
 * Generic file download helper
 * @param blob - File blob to download
 * @param filename - Name of the file
 */
export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Exports all records from a table without the 1000 row limit
 * @param supabase - Supabase client instance
 * @param tableName - Name of the table to export
 * @param columns - Columns to export
 * @param format - Export format ('csv' or 'excel')
 * @param filename - Output filename
 * @param filters - Optional filters to apply
 * @param serialColumn - Optional column name to group entries by serial (groups all entries with same serial together)
 */
export async function exportFullDataset(
  supabase: SupabaseClient,
  tableName: string,
  columns: string[],
  format: 'csv' | 'excel' = 'csv',
  filename: string = `${tableName}-export`,
  filters?: { column: string; value: any; operator?: 'eq' | 'gte' | 'lte' | 'gt' | 'lt' }[],
  serialColumn?: string
) {
  try {
    // Fetch all records in chunks
    const allRecords = await fetchAllRecords(supabase, tableName, '*', 1000, filters)

    console.log(`[v0] Fetched ${allRecords.length} records from ${tableName}`)

    if (allRecords.length === 0) {
      console.warn('No records found to export')
      return
    }

    // Select only the specified columns
    const exportData = allRecords.map((record) => {
      const row: any = {}
      columns.forEach((col) => {
        row[col] = record[col]
      })
      return row
    })

    // Export based on format
    if (format === 'csv') {
      exportToCSV(exportData, columns, `${filename}.csv`, serialColumn)
    } else if (format === 'excel') {
      exportToExcel(exportData, columns, `${filename}.xlsx`, serialColumn)
    }
  } catch (error) {
    console.error('Error exporting data:', error)
    throw error
  }
}
