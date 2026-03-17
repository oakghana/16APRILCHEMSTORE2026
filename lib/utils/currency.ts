/**
 * Currency formatting utilities for Ghana Cedis (GH¢)
 */

/**
 * Format a number as Ghana Cedis with proper thousand separators
 * @param amount - The amount to format
 * @param showSymbol - Whether to include the GH¢ symbol (default: true)
 * @returns Formatted currency string (e.g., "GH¢ 2,375,820.00")
 */
export function formatCurrency(amount: number | string | null | undefined, showSymbol: boolean = true): string {
  if (amount === null || amount === undefined || amount === "") {
    return showSymbol ? "GH¢ 0.00" : "0.00"
  }

  const numAmount = typeof amount === "string" ? parseFloat(amount) : amount

  if (isNaN(numAmount)) {
    return showSymbol ? "GH¢ 0.00" : "0.00"
  }

  const formatted = numAmount.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return showSymbol ? `GH¢ ${formatted}` : formatted
}

/**
 * Parse a currency string back to a number
 * @param currencyString - The currency string to parse (e.g., "GH¢ 2,375,820.00")
 * @returns The numeric value
 */
export function parseCurrency(currencyString: string): number {
  if (!currencyString) return 0
  
  // Remove currency symbol and whitespace, then remove commas
  const cleaned = currencyString
    .replace(/GH[C¢]/gi, "")
    .replace(/,/g, "")
    .trim()
  
  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : num
}

/**
 * Format a number with thousand separators (no currency symbol)
 * @param num - The number to format
 * @returns Formatted number string with commas
 */
export function formatNumber(num: number | string | null | undefined): string {
  if (num === null || num === undefined || num === "") {
    return "0"
  }

  const numValue = typeof num === "string" ? parseFloat(num) : num

  if (isNaN(numValue)) {
    return "0"
  }

  return numValue.toLocaleString("en-GH")
}
