/**
 * Date formatting utilities
 * Standardizes all date displays to dd-mm-yyyy format across the application
 */

export const formatDateToDDMMYYYY = (date: string | Date | null | undefined): string => {
  if (!date) return "—"

  try {
    const dateObj = typeof date === "string" ? new Date(date) : date
    
    // Check if date is valid
    if (isNaN(dateObj.getTime())) {
      return "—"
    }

    const day = String(dateObj.getDate()).padStart(2, "0")
    const month = String(dateObj.getMonth() + 1).padStart(2, "0")
    const year = dateObj.getFullYear()

    return `${day}-${month}-${year}`
  } catch {
    return "—"
  }
}

export const formatDateTimeToDDMMYYYY = (date: string | Date | null | undefined): string => {
  if (!date) return "—"

  try {
    const dateObj = typeof date === "string" ? new Date(date) : date
    
    if (isNaN(dateObj.getTime())) {
      return "—"
    }

    const day = String(dateObj.getDate()).padStart(2, "0")
    const month = String(dateObj.getMonth() + 1).padStart(2, "0")
    const year = dateObj.getFullYear()
    const hours = String(dateObj.getHours()).padStart(2, "0")
    const minutes = String(dateObj.getMinutes()).padStart(2, "0")

    return `${day}-${month}-${year} ${hours}:${minutes}`
  } catch {
    return "—"
  }
}

export const getCurrentDateDDMMYYYY = (): string => {
  return formatDateToDDMMYYYY(new Date())
}

export const getCurrentDateTimeStrISO = (): string => {
  return new Date().toISOString()
}

/**
 * Format number as currency with commas and decimal places
 * @param amount - The amount to format
 * @param currency - Currency code (default: GHS for Ghanaian Cedis)
 * @param decimals - Number of decimal places (default: 2)
 */
export const formatCurrency = (amount: number | string | null | undefined, currency = 'GHS', decimals = 2): string => {
  if (amount === null || amount === undefined) return "—"
  
  try {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount
    
    if (isNaN(num)) return "—"
    
    const formatted = num.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })
    
    return `${currency} ${formatted}`
  } catch {
    return "—"
  }
}
