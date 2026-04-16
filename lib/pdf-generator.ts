import jsPDF from 'jspdf'
import { formatDateToDDMMYYYY, formatCurrency } from '@/lib/date-formatter'
import { numberToWords } from '@/lib/number-to-words'
import { resolveDocumentNumbers } from '@/lib/document-identifiers'

/**
 * PDF generation utilities for all document types in CHEMSTORE
 * Designed to match official COCOBOD paper forms with modern branding
 * 
 * Design Rules:
 * - Professional logo at top
 * - A4 Portrait
 * - Serif/typewriter-style fonts
 * - Solid and dotted ruling lines
 * - Company branding integrated
 * - Modern, clean layout
 * - NO P.I.D references
 * - NO Folio / Ledger Folio fields
 * 
 * RATE HANDLING:
 * - Unit rates are fetched from store_receipt_voucher_items.rate
 * - Fallback to item.unit_price or item.preparation_rate
 * - All rates are formatted as currency (GHS + Pesewas)
 * - Amount = Quantity × Rate
 */

export interface PDFOptions {
  pageSize?: 'a4' | 'letter'
  margins?: { top: number; right: number; bottom: number; left: number }
}

const MARGIN = 20
const PAGE_WIDTH = 210 // A4 width in mm
const PAGE_HEIGHT = 297 // A4 height in mm
const CONTENT_WIDTH = PAGE_WIDTH - (2 * MARGIN)
const CHEMSTORE_LOGO_DATA = 'data:image/png;base64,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'

// Helper to draw dotted line
function drawDottedLine(pdf: jsPDF, x1: number, y1: number, x2: number, y2: number, dotSpacing = 1.5) {
  const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)
  const dots = Math.floor(length / dotSpacing)
  const dx = (x2 - x1) / dots
  const dy = (y2 - y1) / dots
  
  for (let i = 0; i < dots; i += 2) {
    const startX = x1 + dx * i
    const startY = y1 + dy * i
    const endX = x1 + dx * (i + 0.5)
    const endY = y1 + dy * (i + 0.5)
    pdf.line(startX, startY, endX, endY)
  }
}

// Helper to draw underline blank space
function drawUnderlineSpace(pdf: jsPDF, x: number, y: number, width: number) {
  pdf.setLineWidth(0.3)
  pdf.line(x, y + 1, x + width, y + 1)
}

// Helper to add centered header text
function addCenteredHeader(pdf: jsPDF, text: string, y: number, fontSize: number, bold = false) {
  pdf.setFontSize(fontSize)
  pdf.setFont('times', bold ? 'bold' : 'normal')
  pdf.text(text, PAGE_WIDTH / 2, y, { align: 'center' })
}

export function addQCCLogoToPDF(pdf: jsPDF, y: number, logoSize = 18, pageWidth = PAGE_WIDTH) {
  const logoX = pageWidth / 2 - logoSize / 2
  try {
    pdf.addImage(CHEMSTORE_LOGO_DATA, 'PNG', logoX, y, logoSize, logoSize)
    return y + logoSize + 4
  } catch (err) {
    console.warn('[v0] Logo not available:', err)
    return y + 6
  }
}

/**
 * 1. STORE RECEIPT VOUCHER (Store Form - with Logo and Supplier Name)
 * Matches: WhatsApp Image 2026-03-27 at 12.23.21 (2).jpeg
 */
export function generateStoreReceiptVoucherPDF(data: any) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  let y = MARGIN
  y = addQCCLogoToPDF(pdf, y)
  
  // Header with company branding
  addCenteredHeader(pdf, 'QUALITY CONTROL COMPANY LTD', y, 14, true)
  y += 6
  addCenteredHeader(pdf, '(COCOBOD)', y, 12, true)
  y += 8
  
  // Title with underline
  addCenteredHeader(pdf, 'STORE RECEIPT VOUCHER', y, 12, true)
  pdf.setLineWidth(0.5)
  pdf.line(PAGE_WIDTH/2 - 35, y + 1, PAGE_WIDTH/2 + 35, y + 1)
  y += 10
  
  const { srvNumber, batchNumber } = resolveDocumentNumbers(data)

  // Voucher number aligned right
  pdf.setFontSize(10)
  pdf.setFont('times', 'normal')
  pdf.text(`AV ${srvNumber || '0000001'}`, PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 6

  if (batchNumber) {
    pdf.setFontSize(9)
    pdf.text(`Batch No: ${batchNumber}`, PAGE_WIDTH - MARGIN, y, { align: 'right' })
    y += 5
  }
  
  // Instruction text
  pdf.setFontSize(9)
  pdf.text('This ORIGINAL to be handed to the Officer from whom', MARGIN, y)
  y += 4
  pdf.text('the Stores are received)', MARGIN, y)
  y += 8
  
  // Certification section
  pdf.setFont('times', 'normal')
  pdf.text('CERTIFY that I have received into Store the following:-', MARGIN, y)
  y += 8
  
  // From / on a/c of line
  pdf.setFont('times', 'normal')
  pdf.setFontSize(9)
  pdf.text('From', MARGIN, y)

  const fromValue = (data.supplier_name || data.from_name || data.from_source || '').toString().trim()
  const accountValue = (data.account_of || data.receiving_location || data.location_name || '').toString().trim()

  if (fromValue && fromValue.toLowerCase() !== 'n/a') {
    // Show actual supplier name — underlined
    pdf.setFont('times', 'bold')
    pdf.text(fromValue, MARGIN + 12, y)
    pdf.setLineWidth(0.3)
    const fromTextWidth = pdf.getTextWidth(fromValue)
    pdf.line(MARGIN + 12, y + 1, MARGIN + 12 + fromTextWidth, y + 1)
    pdf.setFont('times', 'normal')
  } else {
    drawDottedLine(pdf, MARGIN + 10, y, MARGIN + 80, y)
  }

  pdf.text('on a/c of', MARGIN + 82, y)

  if (accountValue) {
    pdf.setFont('times', 'bold')
    pdf.text(accountValue, MARGIN + 100, y)
    pdf.setLineWidth(0.3)
    const acctTextWidth = pdf.getTextWidth(accountValue)
    pdf.line(MARGIN + 100, y + 1, MARGIN + 100 + acctTextWidth, y + 1)
    pdf.setFont('times', 'normal')
  } else {
    drawDottedLine(pdf, MARGIN + 98, y, PAGE_WIDTH - MARGIN, y)
  }

  y += 12
  
  // Table Header - MERGED Description columns for more space
  const tableTop = y
  // Merged layout: Quantity | Description (merged/expanded) | Rate | Amount | Credit To
  const colWidths = [18, 85, 18, 30, 30]  // Merged description column from [25, 55] to [85]
  const colStarts = [MARGIN]
  for (let i = 1; i < colWidths.length; i++) {
    colStarts.push(colStarts[i-1] + colWidths[i-1])
  }
  
  // Table header row
  pdf.setFontSize(8)
  pdf.setFont('times', 'bold')
  pdf.setLineWidth(0.5)
  
  // Draw header cells
  pdf.rect(colStarts[0], y, colWidths[0], 10)
  pdf.text('Qty', colStarts[0] + colWidths[0]/2, y + 6, { align: 'center' })
  
  pdf.rect(colStarts[1], y, colWidths[1], 10)
  pdf.text('Description of Goods', colStarts[1] + colWidths[1]/2, y + 6, { align: 'center' })
  
  pdf.rect(colStarts[2], y, colWidths[2], 10)
  pdf.text('Rate', colStarts[2] + colWidths[2]/2, y + 6, { align: 'center' })
  
  // Amount header split into GH₵ and Gp
  pdf.rect(colStarts[3], y, colWidths[3], 5)
  pdf.text('Amount', colStarts[3] + colWidths[3]/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[3], y + 5, colWidths[3]/2, 5)
  pdf.text('GHC', colStarts[3] + colWidths[3]/4, y + 9, { align: 'center' })
  pdf.rect(colStarts[3] + colWidths[3]/2, y + 5, colWidths[3]/2, 5)
  pdf.text('Gp', colStarts[3] + 3*colWidths[3]/4, y + 9, { align: 'center' })
  
  // Credit To header
  pdf.rect(colStarts[4], y, colWidths[4], 5)
  pdf.text('Credit To', colStarts[4] + colWidths[4]/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[4], y + 5, colWidths[4]/2, 5)
  pdf.text('Head', colStarts[4] + colWidths[4]/4, y + 9, { align: 'center' })
  pdf.rect(colStarts[4] + colWidths[4]/2, y + 5, colWidths[4]/2, 5)
  pdf.text('Item', colStarts[4] + 3*colWidths[4]/4, y + 9, { align: 'center' })
  
  y += 10
  
  // Table rows — one row per item, each showing its own chemical name
  pdf.setFont('times', 'normal')
  pdf.setFontSize(8)

  const rowHeight = 10
  const numRows = data.items?.length || 0

  for (let i = 0; i < numRows; i++) {
    const item = data.items?.[i]

    // Draw row borders
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    pdf.line(colStarts[3] + colWidths[3]/2, y, colStarts[3] + colWidths[3]/2, y + rowHeight)
    pdf.line(colStarts[4] + colWidths[4]/2, y, colStarts[4] + colWidths[4]/2, y + rowHeight)

    if (item) {
      const quantity = item.quantity || item.quantity_figures || 0
      const description = (item.description || item.chemical_name || item.article || '').toString()
      const rate = item.rate || item.unit_price || item.preparation_rate || 0
      const creditHead = (item.credit_to_head || '').toString()
      const creditItem = (item.credit_to_item || '').toString()

      // Quantity
      pdf.setFontSize(8)
      pdf.text(quantity.toString(), colStarts[0] + 2, y + 6)

      // Description — chemical name in font size 7.5 for readability
      pdf.setFontSize(7.5)
      const descText = description.substring(0, 65)
      pdf.text(descText, colStarts[1] + 2, y + 6)
      pdf.setFontSize(8)

      // Rate
      const rateFormatted = typeof rate === 'number' && !isNaN(rate)
        ? rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '0.00'
      pdf.text(rateFormatted, colStarts[2] + 2, y + 6)

      const amount = quantity * rate
      const cedis = Math.floor(amount)
      const pesewas = Math.round((amount - cedis) * 100)

      pdf.text(cedis.toLocaleString('en-US'), colStarts[3] + 2, y + 6)
      pdf.text(pesewas.toString().padStart(2, '0'), colStarts[3] + colWidths[3]/2 + 2, y + 6)
      pdf.text(creditHead, colStarts[4] + 2, y + 6)
      pdf.text(creditItem, colStarts[4] + colWidths[4]/2 + 2, y + 6)
    }

    y += rowHeight

    if (y > PAGE_HEIGHT - 60) break
  }

  // Calculate and add subtotal row if there are items with rates
  if (data.items && data.items.length > 0 && data.items.some((item: any) => item.rate || item.unit_price)) {
    let subtotalCedis = 0
    let subtotalPesewas = 0
    
    // Sum all amounts
    data.items.forEach((item: any) => {
      const quantity = item.quantity || item.quantity_figures || 0
      const rate = item.rate || item.unit_price || item.preparation_rate || 0
      const amount = quantity * rate
      subtotalCedis += Math.floor(amount)
      subtotalPesewas += Math.round((amount - Math.floor(amount)) * 100)
    })
    
    // Adjust for pesos overflow
    if (subtotalPesewas >= 100) {
      subtotalCedis += Math.floor(subtotalPesewas / 100)
      subtotalPesewas = subtotalPesewas % 100
    }
    
    // Draw subtotal row
    pdf.setFont('times', 'bold')
    pdf.setFontSize(8)
    
    // Draw cells for subtotal row
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    pdf.line(colStarts[3] + colWidths[3]/2, y, colStarts[3] + colWidths[3]/2, y + rowHeight)
    pdf.line(colStarts[4] + colWidths[4]/2, y, colStarts[4] + colWidths[4]/2, y + rowHeight)
    
    // Subtotal label
    pdf.text('SUBTOTAL', colStarts[1] + 2, y + 5)
    
    // Subtotal amount GHC — formatted with comma separators
    pdf.text(subtotalCedis.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }), colStarts[3] + 2, y + 5)
    // Subtotal amount Gp
    pdf.text(subtotalPesewas.toString().padStart(2, '0'), colStarts[3] + colWidths[3]/2 + 2, y + 5)
    
    y += rowHeight
  }
  
  y += 10
  
  // Footer section
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  
  // Date line — show the actual transaction date, not a blank placeholder
  const receiptDateRaw = data.receipt_date || data.voucher_date || data.created_at || new Date().toISOString().split('T')[0]
  let formattedReceiptDate = receiptDateRaw
  try {
    const d = new Date(receiptDateRaw)
    if (!isNaN(d.getTime())) {
      const day = d.getDate().toString().padStart(2, '0')
      const month = (d.getMonth() + 1).toString().padStart(2, '0')
      const year = d.getFullYear()
      formattedReceiptDate = `${day}/${month}/${year}`
    }
  } catch (_) { /* use raw value */ }
  pdf.text(formattedReceiptDate, MARGIN, y)
  y += 10
  
  // Signature of Storekeeper line
  pdf.text('Signature of Storekeeper', PAGE_WIDTH - MARGIN - 45, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 45, y + 1, PAGE_WIDTH - MARGIN, y + 1)
  y += 12
  
  // Bottom note
  pdf.setFontSize(7)
  pdf.text('In case of returns to store the C.R.I.V.S.I.V. OR T.I.V. on which the stores were issued should be', MARGIN, y)
  y += 4
  pdf.text('noted hereon.', MARGIN, y)
  y += 6
  
  // Store Form number
  pdf.setFontSize(8)
  pdf.text('Store Form', PAGE_WIDTH - MARGIN - 20, y)
  
  return pdf
}

/**
 * 2. WAY-BILL (No Folio exists in original)
 * Matches: WhatsApp Image 2026-03-27 at 12.23.21 (1).jpeg
 */
export function generateWaybillPDF(data: any) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  let y = MARGIN
  y = addQCCLogoToPDF(pdf, y)
  
  // Header
  addCenteredHeader(pdf, 'QUALITY CONTROL DIVISION', y, 14, true)
  y += 6
  addCenteredHeader(pdf, '(COCOBOD)', y, 11, true)
  y += 5
  addCenteredHeader(pdf, 'P. O. BOX M 54, Accra', y, 10, false)
  y += 10
  
  // Title with underline
  pdf.setFontSize(14)
  pdf.setFont('times', 'bold')
  pdf.text('WAY - BILL', MARGIN, y)
  pdf.setLineWidth(0.5)
  pdf.line(MARGIN, y + 1, MARGIN + 30, y + 1)
  
  // Waybill number aligned right
  pdf.setFontSize(11)
  pdf.setFont('times', 'normal')
  pdf.text(`QC ${data.form_number || data.waybill_number || '0093051'}`, PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 12
  
  // To line
  pdf.setFontSize(10)
  pdf.text('To', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 8, y, MARGIN + 80, y)
  if (data.to || data.recipient) {
    pdf.text(data.to || data.recipient || '', MARGIN + 10, y - 1)
  }
  y += 8
  
  // More dotted lines for address
  drawDottedLine(pdf, MARGIN, y, MARGIN + 80, y)
  y += 8
  drawDottedLine(pdf, MARGIN, y, MARGIN + 80, y)
  
  // Date on right side
  pdf.text('Date', MARGIN + 100, y - 8)
  drawDottedLine(pdf, MARGIN + 112, y - 8, PAGE_WIDTH - MARGIN, y - 8)
  if (data.date_created || data.date) {
    pdf.text(formatDateToDDMMYYYY(new Date(data.date_created || data.date)), MARGIN + 114, y - 9)
  }
  y += 6
  
  // Items/Spares Per line
  pdf.text('Please receive the following Items / Spares Per:', MARGIN, y)
  y += 8
  
  // More lines
  drawDottedLine(pdf, MARGIN, y, MARGIN + 80, y)
  
  // Vehicle line
  pdf.text('Vehicle', MARGIN + 100, y)
  drawDottedLine(pdf, MARGIN + 115, y, PAGE_WIDTH - MARGIN, y)
  if (data.vehicle) {
    pdf.text(data.vehicle, MARGIN + 117, y - 1)
  }
  y += 10
  
  // Table Header
  pdf.setFontSize(9)
  pdf.setFont('times', 'bold')
  pdf.setLineWidth(0.5)
  
  const colWidths = [25, 90, 55]
  const colStarts = [MARGIN, MARGIN + 25, MARGIN + 115]
  
  // Header row
  pdf.rect(colStarts[0], y, colWidths[0], 8)
  pdf.text('Quantity', colStarts[0] + colWidths[0]/2, y + 5, { align: 'center' })
  
  pdf.rect(colStarts[1], y, colWidths[1], 8)
  pdf.text('Description', colStarts[1] + colWidths[1]/2, y + 5, { align: 'center' })
  
  pdf.rect(colStarts[2], y, colWidths[2], 8)
  pdf.text('Remarks', colStarts[2] + colWidths[2]/2, y + 5, { align: 'center' })
  
  y += 8
  
  // Table rows
  pdf.setFont('times', 'normal')
  pdf.setFontSize(8)
  
  const rowHeight = 8
  const numRows = Math.max(data.items?.length || 0, 15)
  
  for (let i = 0; i < numRows; i++) {
    const item = data.items?.[i]
    
    // Draw row borders
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    
    // Fill in data if item exists
    if (item) {
      pdf.text((item.quantity || '').toString(), colStarts[0] + 2, y + 5)
      pdf.text((item.description || item.chemical_name || '').substring(0, 70), colStarts[1] + 2, y + 5)
      pdf.text((item.remarks || '').substring(0, 45), colStarts[2] + 2, y + 5)
    }
    
    // Add dotted line in each row
    drawDottedLine(pdf, colStarts[0] + 2, y + rowHeight - 2, colStarts[0] + colWidths[0] - 2, y + rowHeight - 2)
    drawDottedLine(pdf, colStarts[1] + 2, y + rowHeight - 2, colStarts[1] + colWidths[1] - 2, y + rowHeight - 2)
    drawDottedLine(pdf, colStarts[2] + 2, y + rowHeight - 2, colStarts[2] + colWidths[2] - 2, y + rowHeight - 2)
    
    y += rowHeight
    
    if (y > PAGE_HEIGHT - 50) break
  }
  
  y += 12
  
  // Footer signatures
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  
  // Left side - Dispatched by and Driver's Name
  drawDottedLine(pdf, MARGIN, y, MARGIN + 50, y)
  y += 4
  pdf.text('Despatched by', MARGIN + 15, y)
  y += 8
  
  drawDottedLine(pdf, MARGIN, y, MARGIN + 50, y)
  y += 4
  pdf.text("Driver's Name", MARGIN + 15, y)
  
  // Right side - Received by and Transported by
  y -= 16
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 55, y, PAGE_WIDTH - MARGIN, y)
  y += 4
  pdf.text('Received by', PAGE_WIDTH - MARGIN - 35, y)
  y += 8
  
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 55, y, PAGE_WIDTH - MARGIN, y)
  y += 4
  pdf.text('Transported by', PAGE_WIDTH - MARGIN - 35, y)
  
  return pdf
}

/**
 * 3. STORE ISSUE VOUCHER (ALLOCATED STORE) - Ledger Folio REMOVED
 * Matches: WhatsApp Image 2026-03-27 at 12.23.20.jpeg
 */
export function generateStoreIssueVoucherPDF(data: any) {
    const { requisitionNumber, sivNumber } = resolveDocumentNumbers(data)

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  let y = MARGIN
  y = addQCCLogoToPDF(pdf, y)
  
  // Header
  addCenteredHeader(pdf, 'QUALITY CONTROL COMPANY LTD', y, 14, true)
  y += 6
  addCenteredHeader(pdf, '(COCOBOD)', y, 12, true)
  y += 10
  
  // Title
  pdf.setFontSize(10)
  pdf.setFont('times', 'normal')
  pdf.text('STORE ISSUE VOUCHER (ALLOCATED STORE)', MARGIN, y)
  
  // Serial number on right - Use SIV/REQ NO. instead of hardcoded fallback
  pdf.setFont('times', 'bold')
  const sivNo = sivNumber || requisitionNumber || 'SIV-PENDING'
  pdf.text(`QCC SL No. (SIV ${sivNo})`, PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 12
  
  // Department line
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  pdf.text('DEPARTMENT', PAGE_WIDTH / 2, y, { align: 'center' })
  drawDottedLine(pdf, PAGE_WIDTH / 2 + 22, y, PAGE_WIDTH - MARGIN, y)
  // Enhanced fallbacks for department
  const dept = data.department || data.dept || data.department_name || data.location || data.station || ''
  if (dept) {
    pdf.text(dept.toString().substring(0, 40), PAGE_WIDTH / 2 + 24, y - 1)
  }
  y += 8
  
  // Issue To line
  pdf.text('Issue To', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 15, y, PAGE_WIDTH / 2 - 10, y)
  pdf.text('in accordance with', PAGE_WIDTH / 2 - 8, y)
  // Enhanced fallbacks for issue_to
  const issueTo = data.issue_to || data.officer_name || data.issueTo || data.issued_to || data.receiver_name || data.station || ''
  if (issueTo) {
    pdf.text(issueTo.toString().substring(0, 40), MARGIN + 17, y - 1)
  }
  y += 8
  
  // Requisition No line
  pdf.text('Requisition No', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 25, y, PAGE_WIDTH / 2 - 10, y)
  pdf.text('the following articles:', PAGE_WIDTH / 2 - 8, y)
  // Enhanced fallbacks for requisition_number
  const reqNo = requisitionNumber
  if (reqNo) {
    pdf.text(reqNo.toString().substring(0, 30), MARGIN + 27, y - 1)
  }
  y += 10
  
  // Table Header - Ledger Folio REMOVED
  pdf.setFontSize(8)
  pdf.setFont('times', 'bold')
  pdf.setLineWidth(0.5)
  
  // Updated columns without Ledger Folio - ADD STOCK LEVEL COLUMNS
  const colWidths = [15, 12, 55, 15, 22, 20, 21]
  const colStarts = [MARGIN]
  for (let i = 1; i < colWidths.length; i++) {
    colStarts.push(colStarts[i-1] + colWidths[i-1])
  }
  
  // Header row
  pdf.rect(colStarts[0], y, colWidths[0], 10)
  pdf.text('Qty', colStarts[0] + colWidths[0]/2, y + 6, { align: 'center' })
  
  pdf.rect(colStarts[1], y, colWidths[1], 10)
  pdf.text('Unit', colStarts[1] + colWidths[1]/2, y + 6, { align: 'center' })
  
  pdf.rect(colStarts[2], y, colWidths[2], 10)
  pdf.text('Article/Chemical', colStarts[2] + colWidths[2]/2, y + 6, { align: 'center' })
  
  pdf.rect(colStarts[3], y, colWidths[3], 10)
  pdf.text('Rate', colStarts[3] + colWidths[3]/2, y + 6, { align: 'center' })
  
  // Amount header split into GH₵ and Gp
  pdf.rect(colStarts[4], y, colWidths[4], 5)
  pdf.text('Amount', colStarts[4] + colWidths[4]/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[4], y + 5, colWidths[4]/2, 5)
  pdf.text('GHC', colStarts[4] + colWidths[4]/4, y + 9, { align: 'center' })
  pdf.rect(colStarts[4] + colWidths[4]/2, y + 5, colWidths[4]/2, 5)
  pdf.text('Gp', colStarts[4] + 3*colWidths[4]/4, y + 9, { align: 'center' })
  
  // Stock level columns
  pdf.rect(colStarts[5], y, colWidths[5], 5)
  pdf.text('Current', colStarts[5] + colWidths[5]/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[5], y + 5, colWidths[5], 5)
  pdf.text('Stock', colStarts[5] + colWidths[5]/2, y + 9, { align: 'center' })
  
  pdf.rect(colStarts[6], y, colWidths[6], 5)
  pdf.text('After', colStarts[6] + colWidths[6]/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[6], y + 5, colWidths[6], 5)
  pdf.text('Issue', colStarts[6] + colWidths[6]/2, y + 9, { align: 'center' })
  
  y += 10
  
  // Table rows
  pdf.setFont('times', 'normal')
  pdf.setFontSize(7)
  
  const rowHeight = 8
  const numRows = data.items?.length || 0
  
  for (let i = 0; i < numRows; i++) {
    const item = data.items?.[i]
    
    // Draw row borders
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    
    // Split amount column
    pdf.line(colStarts[4] + colWidths[4]/2, y, colStarts[4] + colWidths[4]/2, y + rowHeight)
    
    // Fill in data if item exists
    if (item) {
      // Support both field naming conventions from different call sites
      const quantity = Number(item.qty_issued ?? item.qty_approved ?? item.quantity ?? item.quantity_figures ?? 0)
      const unit = item.unit || item.measurement_unit || ''
      const description = item.article || item.description || item.chemical_name || item.chemical?.name || ''
      const rate = Number(item.rate_ghc ?? item.rate ?? item.unit_price ?? item.preparation_rate ?? 0)
      const currentStock = Number(item.current_stock ?? item.stock_on_hand ?? 0)
      const stockAfterIssue = Number(item.stock_after_issuance ?? Math.max(0, currentStock - quantity))
      
      pdf.text(quantity.toString(), colStarts[0] + 2, y + 5)
      pdf.text(unit.substring(0, 8), colStarts[1] + 2, y + 5)
      pdf.text(description.substring(0, 35), colStarts[2] + 2, y + 5)
      // Rate - formatted as currency
      const rateFormatted2 = typeof rate === 'number' && !isNaN(rate) ? rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'
      pdf.text(rateFormatted2, colStarts[3] + 2, y + 5)
      
      const amount = Number(item.amount ?? item.amount_ghs ?? ((Number(item.amt_ghc || 0) + Number(item.amt_gp || 0) / 100)) ?? (quantity * rate))
      const cedis = Math.floor(amount)
      const pesewas = Math.round((amount - cedis) * 100)
      // Amount GHS - formatted as number (GHS symbol shown in header)
      const amountFormatted2 = cedis.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
      pdf.text(amountFormatted2, colStarts[4] + 2, y + 5)
      pdf.text(pesewas.toString().padStart(2, '0'), colStarts[4] + colWidths[4]/2 + 2, y + 5)
      
      // Stock levels
      pdf.text(currentStock.toString(), colStarts[5] + 2, y + 5)
      pdf.text(stockAfterIssue.toString(), colStarts[6] + 2, y + 5)
    }
    
    y += rowHeight
    
    if (y > PAGE_HEIGHT - 60) break
  }
  
  // Calculate and add subtotal row if there are items with rates
  if (data.items && data.items.length > 0 && data.items.some((item: any) => item.rate_ghc || item.rate || item.unit_price)) {
    let subtotalCedis = 0
    let subtotalPesewas = 0
    
    // Sum all amounts — support both rate_ghc and rate field names
    data.items.forEach((item: any) => {
      const quantity = Number(item.qty_issued ?? item.qty_approved ?? item.quantity ?? item.quantity_figures ?? 0)
      const rate = Number(item.rate_ghc ?? item.rate ?? item.unit_price ?? item.preparation_rate ?? 0)
      const amount = Number(item.amount ?? item.amount_ghs ?? ((Number(item.amt_ghc || 0) + Number(item.amt_gp || 0) / 100)) ?? (quantity * rate))
      subtotalCedis += Math.floor(amount)
      subtotalPesewas += Math.round((amount - Math.floor(amount)) * 100)
    })
    
    // Adjust for pesos overflow
    if (subtotalPesewas >= 100) {
      subtotalCedis += Math.floor(subtotalPesewas / 100)
      subtotalPesewas = subtotalPesewas % 100
    }
    
    // Draw subtotal row
    pdf.setFont('times', 'bold')
    pdf.setFontSize(7)
    
    // Draw cells for subtotal row
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    pdf.line(colStarts[4] + colWidths[4]/2, y, colStarts[4] + colWidths[4]/2, y + rowHeight)
    
    // Subtotal label
    pdf.text('SUBTOTAL', colStarts[2] + 2, y + 5)
    
    // Subtotal amount GHC
    pdf.text(subtotalCedis.toString(), colStarts[4] + 2, y + 5)
    // Subtotal amount Gp
    pdf.text(subtotalPesewas.toString().padStart(2, '0'), colStarts[4] + colWidths[4]/2 + 2, y + 5)
    
    y += rowHeight
  }
  
  y += 10
  
  // Footer section
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  
  // Date line
  drawDottedLine(pdf, MARGIN, y, MARGIN + 50, y)
  pdf.text('.20', MARGIN + 52, y)
  drawDottedLine(pdf, MARGIN + 58, y, MARGIN + 70, y)
  y += 10
  
  // Storekeeper signature
  pdf.text('Storekeeper', PAGE_WIDTH - MARGIN - 25, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 50, y + 1, PAGE_WIDTH - MARGIN, y + 1)
  y += 12
  
  // Countersignature line
  pdf.text('Countersignature of Supervising Officer', PAGE_WIDTH - MARGIN - 60, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 60, y + 1, PAGE_WIDTH - MARGIN, y + 1)
  y += 10
  
  // Received section
  pdf.text('Received', MARGIN, y)
  y += 8
  
  // Date and signature
  drawDottedLine(pdf, MARGIN, y, MARGIN + 50, y)
  pdf.text('.20', MARGIN + 52, y)
  drawDottedLine(pdf, MARGIN + 58, y, MARGIN + 70, y)
  
  pdf.text('Signature and Title', PAGE_WIDTH - MARGIN - 35, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 50, y + 1, PAGE_WIDTH - MARGIN, y + 1)
  y += 8
  
  // Store Form 4
  pdf.text('Store Form 4', PAGE_WIDTH - MARGIN - 20, y)
  
  return pdf
}

/**
 * 4. STORE REQUISITION (Folio REMOVED)
 * Matches: WhatsApp Image 2026-03-27 at 12.23.21.jpeg
 */
export function generateStoreRequisitionPDF(data: any) {
    const { requisitionNumber } = resolveDocumentNumbers(data)

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  let y = MARGIN
  y = addQCCLogoToPDF(pdf, y)
  
  // Header
  addCenteredHeader(pdf, 'QUALITY CONTROL DIVISION (COCOBOD)', y, 12, true)
  y += 8
  addCenteredHeader(pdf, 'REQUISITION', y, 14, true)
  y += 6
  
  // QC Number on right
  pdf.setFontSize(10)
  pdf.setFont('times', 'bold')
  pdf.text('ORIGINAL', PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 5
  pdf.text(`QC No ${requisitionNumber || data.qc_number || '0146581'}`, PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 5
  
  // Stores Requisition No
  addCenteredHeader(pdf, `(STORES REQUISITION No. ${data.form_number || '36'})`, y, 10, false)
  pdf.setLineWidth(0.5)
  pdf.line(PAGE_WIDTH/2 - 40, y + 1, PAGE_WIDTH/2 + 40, y + 1)
  y += 12
  
  // TO THE STOREKEEPER line — auto-populated with store keeper name
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  pdf.text('TO THE STOREKEEPER', MARGIN, y)
  
  // Auto-populate storekeeper name if available
  const storekeeperName = data.storekeeper_name || data.store_keeper_name || data.to_storekeeper || ''
  if (storekeeperName) {
    pdf.text(storekeeperName, MARGIN + 38, y)
  } else {
    drawDottedLine(pdf, MARGIN + 38, y, PAGE_WIDTH - MARGIN - 40, y)
  }
  
  // Date on right
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 35, y, PAGE_WIDTH - MARGIN - 15, y)
  pdf.text('.20', PAGE_WIDTH - MARGIN - 13, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 10, y, PAGE_WIDTH - MARGIN, y)
  y += 8
  
  // Please issue to line
  pdf.text('Please issue to', MARGIN + 60, y)
  drawDottedLine(pdf, MARGIN + 82, y, PAGE_WIDTH - MARGIN - 50, y)
  pdf.text('DEPT', PAGE_WIDTH - MARGIN - 48, y)
  drawDottedLine(pdf, PAGE_WIDTH - MARGIN - 35, y, PAGE_WIDTH - MARGIN, y)
  if (data.issue_to || data.officer_name) {
    pdf.text(data.issue_to || data.officer_name || '', MARGIN + 84, y - 1)
  }
  if (data.department) {
    pdf.text(data.department, PAGE_WIDTH - MARGIN - 33, y - 1)
  }
  y += 10
  
  // Table Header - Folio REMOVED
  pdf.setFontSize(8)
  pdf.setFont('times', 'bold')
  pdf.setLineWidth(0.5)
  
  // Updated columns without Folio
  const colWidths = [15, 20, 35, 25, 30, 45]
  const colStarts = [MARGIN]
  for (let i = 1; i < colWidths.length; i++) {
    colStarts.push(colStarts[i-1] + colWidths[i-1])
  }
  
  // Header row
  pdf.rect(colStarts[0], y, colWidths[0], 12)
  pdf.text('Item', colStarts[0] + colWidths[0]/2, y + 5, { align: 'center' })
  pdf.text('No.', colStarts[0] + colWidths[0]/2, y + 9, { align: 'center' })
  
  pdf.rect(colStarts[1], y, colWidths[1], 12)
  pdf.text('Stock', colStarts[1] + colWidths[1]/2, y + 5, { align: 'center' })
  pdf.text('on', colStarts[1] + colWidths[1]/2, y + 9, { align: 'center' })
  pdf.text('Hand', colStarts[1] + colWidths[1]/2, y + 11, { align: 'center' })
  
  // Quantity Required header spans two columns
  pdf.rect(colStarts[2], y, colWidths[2] + colWidths[3], 6)
  pdf.text('QUANTITY REQUIRED', colStarts[2] + (colWidths[2] + colWidths[3])/2, y + 4, { align: 'center' })
  pdf.rect(colStarts[2], y + 6, colWidths[2], 6)
  pdf.text('Words', colStarts[2] + colWidths[2]/2, y + 10, { align: 'center' })
  pdf.rect(colStarts[3], y + 6, colWidths[3], 6)
  pdf.text('Figures', colStarts[3] + colWidths[3]/2, y + 10, { align: 'center' })
  
  pdf.rect(colStarts[4], y, colWidths[4], 12)
  pdf.text('Works', colStarts[4] + colWidths[4]/2, y + 5, { align: 'center' })
  pdf.text('Order No.', colStarts[4] + colWidths[4]/2, y + 9, { align: 'center' })
  
  pdf.rect(colStarts[5], y, colWidths[5], 12)
  pdf.text('Description', colStarts[5] + colWidths[5]/2, y + 7, { align: 'center' })
  
  y += 12
  
  // Table rows - only show actual items, no empty rows for single entries
  // Support both items[] and requisition_items[] as different components use different naming
  pdf.setFont('times', 'normal')
  pdf.setFontSize(8)
  
  const rowHeight = 8
  const itemsArray = data.items || data.requisition_items || []
  const actualItems = itemsArray.length || 0
  // Only add extra rows if there are multiple items (minimum 2), otherwise just show actual items
  const numRows = actualItems <= 1 ? actualItems : Math.max(actualItems, 2)
  
  for (let i = 0; i < numRows; i++) {
    const item = itemsArray[i]
    
    // Draw row borders
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    
    // Fill in data if item exists
    if (item) {
      pdf.text((i + 1).toString(), colStarts[0] + 2, y + 5)
      pdf.text((item.stock_on_hand || '').toString(), colStarts[1] + 2, y + 5)
      
      // Auto-generate words from figures if not provided
      const quantityFigures = item.quantity || item.quantity_figures || ''
      let quantityWords = item.quantity_words || ''
      if (!quantityWords && quantityFigures) {
        // Convert figures to words automatically
        const figureNum = parseFloat(quantityFigures.toString())
        if (!isNaN(figureNum)) {
          quantityWords = numberToWords(figureNum)
        }
      }
      
      pdf.text(quantityWords.toString().substring(0, 25), colStarts[2] + 2, y + 5)
      pdf.text(quantityFigures.toString(), colStarts[3] + 2, y + 5)
      pdf.text((item.works_order_no || '').toString(), colStarts[4] + 2, y + 5)
      // Try multiple fallbacks for chemical name
      const chemicalName = item.description || item.chemical_name || item.chemical?.name || ''
      pdf.text(chemicalName.substring(0, 35), colStarts[5] + 2, y + 5)
    }
    
    y += rowHeight
    
    if (y > PAGE_HEIGHT - 55) break
  }
  
  y += 8
  
  // Footer section
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  
  // Declaration line
  pdf.text('The above stores are required for immediate use/another store', MARGIN, y)
  y += 8
  
  // Name of Officer
  pdf.text('Name of Officer', PAGE_WIDTH / 2, y)
  drawDottedLine(pdf, PAGE_WIDTH / 2 + 25, y, PAGE_WIDTH - MARGIN, y)
  if (data.officer_name) {
    pdf.text(data.officer_name, PAGE_WIDTH / 2 + 27, y - 1)
  }
  y += 8
  
  // Signature and Rank
  pdf.text('Signature and Rank of Officer', PAGE_WIDTH / 2, y)
  drawDottedLine(pdf, PAGE_WIDTH / 2 + 42, y, PAGE_WIDTH - MARGIN, y)
  if (data.officer_rank) {
    pdf.text(data.officer_rank, PAGE_WIDTH / 2 + 44, y - 1)
  }
  y += 10
  
  // Bottom note
  pdf.setFontSize(7)
  pdf.text('The original copy of this requisition must be presented when stores are required', MARGIN, y)
  y += 4
  pdf.text('The officer signing the requisition should strike out whichever does not apply.', MARGIN, y)
  
  // Stores Form No
  pdf.setFontSize(8)
  pdf.text('Stores Form No. 6', PAGE_WIDTH - MARGIN, y, { align: 'right' })
  
  return pdf
}

/**
 * 5. MATERIAL RETURN BOOK (Folio REMOVED)
 * Matches: Screenshot 2026-03-28 091754.jpg
 */
export function generateMaterialReturnPDF(data: any) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  let y = addQCCLogoToPDF(pdf, MARGIN) + 6
  
  // Header
  addCenteredHeader(pdf, 'QUALITY CONTROL DIVISION', y, 14, true)
  y += 6
  addCenteredHeader(pdf, '(GHANA COCOA BOARD)', y, 11, true)
  y += 8
  
  // Return number on right
  pdf.setFontSize(11)
  pdf.setFont('times', 'normal')
  pdf.text(data.return_number || data.form_number || '042451', PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 6
  
  // Title
  addCenteredHeader(pdf, 'MATERIAL RETURN BOOK', y, 12, true)
  pdf.setLineWidth(0.5)
  pdf.line(PAGE_WIDTH/2 - 35, y + 1, PAGE_WIDTH/2 + 35, y + 1)
  y += 6
  
  // Certification line
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  pdf.text('I CERTIFY that I have returned into Store the following:-', PAGE_WIDTH / 2, y, { align: 'center' })
  
  // Original label
  pdf.setFont('times', 'bold')
  pdf.text('Original', PAGE_WIDTH - MARGIN, y, { align: 'right' })
  y += 8
  
  // From line - populate from location or requester info
  pdf.setFont('times', 'normal')
  pdf.text('From', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 12, y, PAGE_WIDTH - MARGIN, y)
  const fromLocation = data.from_name || data.from_location_name || data.from_location || data.returned_by_name || data.requester_location || ''
  if (fromLocation) {
    pdf.text(fromLocation.substring(0, 70), MARGIN + 14, y - 1)
  }
  y += 10
  
  // Table Header - Folio REMOVED
  pdf.setFontSize(8)
  pdf.setFont('times', 'bold')
  pdf.setLineWidth(0.5)
  
  const colWidths = [25, 25, 80, 40]
  const colStarts = [MARGIN]
  for (let i = 1; i < colWidths.length; i++) {
    colStarts.push(colStarts[i-1] + colWidths[i-1])
  }
  
  // Header row
  pdf.rect(colStarts[0], y, colWidths[0], 8)
  pdf.text('Date', colStarts[0] + colWidths[0]/2, y + 5, { align: 'center' })
  
  pdf.rect(colStarts[1], y, colWidths[1], 8)
  pdf.text('Quantity', colStarts[1] + colWidths[1]/2, y + 5, { align: 'center' })
  
  pdf.rect(colStarts[2], y, colWidths[2], 8)
  pdf.text('Description of Goods', colStarts[2] + colWidths[2]/2, y + 5, { align: 'center' })
  
  pdf.rect(colStarts[3], y, colWidths[3], 8)
  pdf.text('Remarks', colStarts[3] + colWidths[3]/2, y + 5, { align: 'center' })
  
  y += 8
  
  // Table rows - only show actual items, no empty rows for single entries
  pdf.setFont('times', 'normal')
  pdf.setFontSize(8)
  
  const rowHeight = 8
  const actualItemsCount = data.items?.length || 0
  // Only add extra rows if there are multiple items, otherwise just show actual items
  const numRows = actualItemsCount <= 1 ? actualItemsCount : Math.max(actualItemsCount, 2)
  
  for (let i = 0; i < numRows; i++) {
    const item = data.items?.[i]
    
    // Draw row borders
    for (let j = 0; j < colWidths.length; j++) {
      pdf.rect(colStarts[j], y, colWidths[j], rowHeight)
    }
    
    // Fill in data if item exists
    if (item) {
      pdf.text((item.date ? formatDateToDDMMYYYY(new Date(item.date)) : ''), colStarts[0] + 2, y + 5)
      pdf.text((item.quantity || '').toString(), colStarts[1] + 2, y + 5)
      pdf.text((item.description || item.chemical_name || '').substring(0, 60), colStarts[2] + 2, y + 5)
      pdf.text((item.remarks || '').substring(0, 30), colStarts[3] + 2, y + 5)
    }
    
    y += rowHeight
    
    if (y > PAGE_HEIGHT - 50) break
  }
  
  y += 15
  
  // Footer section
  pdf.setFontSize(9)
  pdf.setFont('times', 'normal')
  
  // Receiving Officer line - populate from the receiving officer data
  pdf.text('Receiving Officer', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 28, y, MARGIN + 80, y)
  const receivingOfficer = data.receiving_officer_name || data.to_location_name || data.receiving_officer_id || ''
  if (receivingOfficer) {
    pdf.text(receivingOfficer.substring(0, 35), MARGIN + 30, y - 1)
  }
  
  // Officer in Charge line - populate from officer in charge data
  pdf.text('Officer in Charge', PAGE_WIDTH / 2, y)
  drawDottedLine(pdf, PAGE_WIDTH / 2 + 28, y, PAGE_WIDTH - MARGIN, y)
  const officerInCharge = data.officer_in_charge_name || data.hod_name || data.approver_name || ''
  if (officerInCharge) {
    pdf.text(officerInCharge.substring(0, 40), PAGE_WIDTH / 2 + 30, y - 1)
  }
  y += 10
  
  // Date line - populate from return date or created date
  pdf.text('Date', MARGIN, y)
  drawDottedLine(pdf, MARGIN + 10, y, MARGIN + 50, y)
  const returnDate = data.return_date || data.created_at || new Date().toISOString()
  if (returnDate) {
    const dateStr = formatDateToDDMMYYYY(new Date(returnDate))
    const [day, month, year] = dateStr.split('/')
    pdf.text(day + '/' + month, MARGIN + 12, y - 1)
    pdf.text('.20' + year.substring(2), MARGIN + 44, y)
  } else {
    pdf.text('.20', MARGIN + 52, y)
  }
  drawDottedLine(pdf, MARGIN + 58, y, MARGIN + 70, y)
  
  return pdf
}

// Legacy function aliases for backward compatibility
export function generateChemicalIssuanceVoucherPDF(data: any) {
  return generateStoreIssueVoucherPDF(data)
}

export function generateChemicalReceiptPDF(data: any) {
  return generateStoreReceiptVoucherPDF(data)
}

export function generateMaterialGoodsReturnPDF(data: any) {
  return generateMaterialReturnPDF(data)
}

export function generateRequisitionPDF(data: any) {
  return generateStoreRequisitionPDF(data)
}

/**
 * Stock Reports PDF Generation
 */
export function generateStockReportPDF(options: {
  reportType: string
  data: any[]
  summary?: any
  dateFrom?: string
  dateTo?: string
  location?: string
  chemical?: string
}) {
  const { reportType, data, summary, dateFrom, dateTo } = options
  
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  })

  let y = MARGIN
  const pageWidth = 297 // A4 landscape
  const contentWidth = pageWidth - (2 * MARGIN)

  y = addQCCLogoToPDF(pdf, y, 16, pageWidth)

  // Header
  pdf.setFontSize(16)
  pdf.setFont('times', 'bold')
  pdf.text(`CHEMSTORE - ${reportType === 'balance' ? 'Stock Balance' : reportType === 'receipt' ? 'Receipt' : reportType === 'issuance' ? 'Issuance' : 'Usage'} Report`, pageWidth / 2, y, { align: 'center' })
  y += 8

  // Date range
  pdf.setFontSize(10)
  pdf.setFont('times', 'normal')
  const dateText = dateFrom || dateTo 
    ? `Period: ${dateFrom || 'N/A'} to ${dateTo || 'N/A'}`
    : 'Current Data'
  pdf.text(dateText, pageWidth / 2, y, { align: 'center' })
  y += 6
  pdf.text(`Generated: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, pageWidth / 2, y, { align: 'center' })
  y += 10

  // Summary metrics
  if (summary) {
    pdf.setFontSize(10)
    pdf.setFont('times', 'bold')
    pdf.text('Summary', MARGIN, y)
    y += 6

    pdf.setFont('times', 'normal')
    pdf.setFontSize(9)
    const metrics = [
      `Total Chemicals: ${summary.totalChemicals}`,
      `Total Locations: ${summary.totalLocations}`,
      `Low Stock Items: ${summary.lowStockItems}`,
      `Recent Transactions: ${summary.recentTransactions}`
    ]
    
    metrics.forEach((metric, idx) => {
      pdf.text(metric, MARGIN + 5, y)
      if ((idx + 1) % 2 === 0) y += 5
      else y += 0
    })
    y += 8
  }

  // Table headers
  pdf.setFont('times', 'bold')
  pdf.setFontSize(9)
  
  let colWidth: number[]
  let headers: string[]

  if (reportType === 'balance') {
    headers = ['Location', 'Chemical', 'Current', 'Min', 'Max', 'Reserved', 'Available', 'Unit', 'Last Updated']
    colWidth = [30, 35, 20, 15, 15, 18, 18, 15, 30]
  } else {
    headers = ['Date', 'Type', 'Chemical', 'Location', 'Quantity', 'Unit', 'Reference', 'Notes']
    colWidth = [25, 20, 35, 30, 20, 15, 30, 40]
  }

  let x = MARGIN
  headers.forEach((header, idx) => {
    pdf.text(header, x, y, { align: 'center', maxWidth: colWidth[idx] })
    x += colWidth[idx]
  })
  y += 7

  // Draw line
  pdf.setLineWidth(0.5)
  pdf.line(MARGIN, y, pageWidth - MARGIN, y)
  y += 3

  // Table data
  pdf.setFont('times', 'normal')
  pdf.setFontSize(8)
  
  data.slice(0, 50).forEach((row: any) => {
    if (y > 270) {
      pdf.addPage()
      y = MARGIN
    }

    x = MARGIN
    if (reportType === 'balance') {
      const values = [
        row.location || '',
        row.chemical || '',
        (row.currentStock || 0).toLocaleString(),
        (row.minimumStock || 0).toLocaleString(),
        (row.maximumStock || 0).toLocaleString(),
        (row.reservedStock || 0).toLocaleString(),
        (row.availableStock || 0).toLocaleString(),
        row.unit || '',
        new Date(row.lastUpdated).toLocaleDateString()
      ]
      values.forEach((val, idx) => {
        const align = ['currentStock', 'minimumStock', 'maximumStock', 'reservedStock', 'availableStock'].includes(headers[idx]) ? 'right' : 'left'
        pdf.text(String(val), x + 2, y, { maxWidth: colWidth[idx] - 4, align })
        x += colWidth[idx]
      })
    } else {
      const values = [
        new Date(row.date).toLocaleDateString(),
        row.type || '',
        row.chemical || '',
        row.location || '',
        (row.quantity || 0).toLocaleString(),
        row.unit || '',
        row.reference || '',
        row.notes || ''
      ]
      values.forEach((val, idx) => {
        const align = idx === 4 ? 'right' : 'left'
        pdf.text(String(val), x + 2, y, { maxWidth: colWidth[idx] - 4, align })
        x += colWidth[idx]
      })
    }
    y += 5
  })

  // Footer
  pdf.setFontSize(8)
  pdf.setFont('times', 'normal')
  pdf.text(`Total Records: ${data.length}`, MARGIN, pageWidth - 10)
  
  // Download
  pdf.save(`stock-${reportType}-report-${new Date().toISOString().split('T')[0]}.pdf`)
}

/**
 * Download PDF file
 */
export function downloadPDF(pdf: jsPDF, filename: string) {
  pdf.save(filename)
}

