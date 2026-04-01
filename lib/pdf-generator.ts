import jsPDF from 'jspdf'
import { formatDateToDDMMYYYY, formatCurrency } from '@/lib/date-formatter'

/**
 * PDF generation utilities for all document types in CHEMSTORE
 */

export interface PDFOptions {
  pageSize?: 'a4' | 'letter'
  margins?: { top: number; right: number; bottom: number; left: number }
  fontSizeBody?: number
  fontSizeHeader?: number
  lineHeight?: number
}

const DEFAULT_OPTIONS: PDFOptions = {
  pageSize: 'a4',
  margins: { top: 20, right: 20, bottom: 20, left: 20 },
  fontSizeBody: 10,
  fontSizeHeader: 14,
  lineHeight: 5,
}

// Base64 encoded CHEMSTORE logo - embedded directly for PDF generation
const CHEMSTORE_LOGO_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

/**
 * Add CHEMSTORE logo/branding to PDF header with proper positioning
 */
function addLogotoPDF(pdf: jsPDF, pageWidth: number) {
  try {
    // Add visual branding circle on top-left
    pdf.setDrawColor(139, 69, 19) // Brown color for QCC branding
    pdf.setLineWidth(1.5)
    pdf.circle(12, 14, 8, 'S') // Circle for logo space
    
    // Add branding text
    pdf.setFontSize(5)
    pdf.setFont(undefined, 'bold')
    pdf.text('QCC', 12, 15, { align: 'center' })
    
    // Add QCC CHEMSTORE text on top right
    pdf.setFontSize(8)
    pdf.setFont(undefined, 'bold')
    pdf.setTextColor(139, 69, 19) // Brown color for text
    pdf.text('QUALITY CONTROL COMPANY LTD', pageWidth - 10, 10, { align: 'right' })
    pdf.setFontSize(7)
    pdf.text('(COCOBOD) CHEMSTORE', pageWidth - 10, 14, { align: 'right' })
    
    // Reset color
    pdf.setTextColor(0, 0, 0)
    
  } catch (error) {
    console.warn('Could not add logo to PDF:', error)
  }
}

/**
 * Generate Chemical Issuance Voucher PDF - Modern Design
 */
export function generateChemicalIssuanceVoucherPDF(voucherData: any) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 15
  const contentWidth = pageWidth - (2 * margin)
  let yPosition = margin

  // Header Section - Logo and Title
  pdf.setDrawColor(139, 69, 19) // Brown color
  pdf.setLineWidth(0.5)
  
  // Draw top border line
  pdf.line(margin, yPosition, pageWidth - margin, yPosition)
  yPosition += 3

  // Logo circle on the left
  pdf.setDrawColor(139, 69, 19)
  pdf.setLineWidth(2)
  pdf.circle(margin + 5, yPosition + 4, 5, 'S')
  pdf.setFontSize(6)
  pdf.setFont(undefined, 'bold')
  pdf.setTextColor(139, 69, 19)
  pdf.text('QCC', margin + 5, yPosition + 5, { align: 'center' })

  // Title and company info centered
  pdf.setFontSize(11)
  pdf.setFont(undefined, 'bold')
  pdf.setTextColor(0, 0, 0)
  pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition + 2, { align: 'center' })
  
  pdf.setFontSize(10)
  pdf.text('STORE ISSUE VOUCHER', pageWidth / 2, yPosition + 7, { align: 'center' })
  
  // Serial number on the right
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'bold')
  pdf.setTextColor(139, 69, 19)
  pdf.text(`Serial No: ${voucherData.voucherNumber || 'N/A'}`, pageWidth - margin, yPosition + 2, { align: 'right' })
  
  yPosition += 16

  // Details section
  pdf.setFont(undefined, 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(0, 0, 0)
  
  const detailsY = yPosition
  pdf.text(`Department: ${voucherData.department || 'N/A'}`, margin, detailsY)
  pdf.text(`Officer: ${voucherData.officer_name || 'N/A'}`, margin, detailsY + 5)
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(voucherData.date_issued || new Date()))}`, margin, detailsY + 10)
  
  yPosition += 16

  // Table section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'bold')
  
  // Table headers background
  pdf.setFillColor(220, 220, 220)
  pdf.rect(margin, yPosition - 3, contentWidth, 5, 'F')
  
  pdf.text('Qty', margin + 2, yPosition + 1)
  pdf.text('Unit', margin + 15, yPosition + 1)
  pdf.text('Description', margin + 30, yPosition + 1)
  pdf.text('Rate (GHc)', margin + 120, yPosition + 1)
  pdf.text('Amount (GHc)', margin + 155, yPosition + 1)
  
  yPosition += 7

  // Table rows
  pdf.setFont(undefined, 'normal')
  let totalAmount = 0
  if (voucherData.items && voucherData.items.length > 0) {
    voucherData.items.forEach((item: any) => {
      const itemAmount = (item.quantity_figures || 0) * (item.rate || 0)
      totalAmount += itemAmount

      const qty = item.quantity_figures?.toString() || '0'
      const unit = item.unit || ''
      const description = (item.description || '').substring(0, 35)
      const rate = formatCurrency(item.rate || 0, '', 2)
      const amount = formatCurrency(itemAmount, '', 2)

      pdf.text(qty, margin + 2, yPosition)
      pdf.text(unit, margin + 15, yPosition)
      pdf.text(description, margin + 30, yPosition)
      pdf.text(rate, margin + 120, yPosition, { align: 'right' })
      pdf.text(amount, margin + 155, yPosition, { align: 'right' })
      
      yPosition += 5

      if (yPosition > pageHeight - 25) {
        pdf.addPage()
        yPosition = margin
      }
    })
  }

  yPosition += 5

  // Total line
  pdf.setDrawColor(139, 69, 19)
  pdf.setLineWidth(0.5)
  pdf.line(margin + 100, yPosition, pageWidth - margin, yPosition)
  yPosition += 4

  pdf.setFont(undefined, 'bold')
  pdf.setFontSize(10)
  const totalFormatted = formatCurrency(totalAmount, 'GHc', 2)
  pdf.text(`TOTAL: ${totalFormatted}`, pageWidth - margin, yPosition, { align: 'right' })
  
  yPosition += 12

  // Signature section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'normal')
  pdf.line(margin, yPosition, margin + 40, yPosition)
  pdf.text('Storekeeper Signature', margin + 20, yPosition + 3, { align: 'center' })
  
  pdf.line(pageWidth - margin - 40, yPosition, pageWidth - margin, yPosition)
  pdf.text('Receiving Officer Signature', pageWidth - margin - 20, yPosition + 3, { align: 'center' })

  return pdf
}

  yPosition += 15

  // Signatures
  pdf.setFont(undefined, 'normal')
  pdf.setFontSize(8)
  pdf.line(20, yPosition, 60, yPosition)
  yPosition += 2
  pdf.text('Storekeeper Signature', 20, yPosition)

  pdf.line(120, yPosition - 7, 160, yPosition - 7)
  pdf.text('Receiving Officer Signature', 120, yPosition)

  yPosition = pageHeight - 10
  pdf.setFontSize(8)
  pdf.text('Store Form 4', pageWidth / 2, yPosition, { align: 'center' })

  return pdf
}

/**
 * Generate Chemical Receipt PDF
 */
export function generateChemicalReceiptPDF(receiptData: any) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 15
  const contentWidth = pageWidth - (2 * margin)
  let yPosition = margin

  // Header - Logo and title
  addLogotoPDF(pdf, pageWidth)

  yPosition += 12

  // Title Section
  pdf.setFontSize(11)
  pdf.setFont(undefined, 'bold')
  pdf.setTextColor(0, 0, 0)
  pdf.text('CHEMICAL RECEIPT FORM', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 8

  // Receipt Details
  pdf.setFontSize(9)
  pdf.setFont(undefined, 'normal')
  pdf.text(`Receipt Number: ${receiptData.receipt_number || 'N/A'}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(receiptData.receipt_date))}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Location: ${receiptData.location_name || 'N/A'}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Supplier: ${receiptData.supplier_name || 'N/A'}`, margin, yPosition)
  yPosition += 10

  // Table section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'bold')
  
  // Table headers with background
  pdf.setFillColor(220, 220, 220)
  pdf.rect(margin, yPosition - 3, contentWidth, 5, 'F')
  
  pdf.text('Chemical Name', margin + 2, yPosition + 1)
  pdf.text('Qty', margin + 70, yPosition + 1)
  pdf.text('Unit', margin + 85, yPosition + 1)
  pdf.text('Unit Price (GHc)', margin + 100, yPosition + 1)
  pdf.text('Total (GHc)', margin + 155, yPosition + 1)
  
  yPosition += 7

  // Table rows
  pdf.setFont(undefined, 'normal')
  let totalAmount = 0
  if (receiptData.items && receiptData.items.length > 0) {
    receiptData.items.forEach((item: any) => {
      const itemTotal = (item.quantity || 0) * (item.unit_price || 0)
      totalAmount += itemTotal

      const chemicalName = (item.chemical_name || '').substring(0, 60)
      const quantity = (item.quantity || 0).toString()
      const unit = item.unit || ''
      const unitPrice = formatCurrency(item.unit_price || 0, '', 2)
      const total = formatCurrency(itemTotal, '', 2)

      pdf.text(chemicalName, margin + 2, yPosition)
      pdf.text(quantity, margin + 70, yPosition)
      pdf.text(unit, margin + 85, yPosition)
      pdf.text(unitPrice, margin + 100, yPosition, { align: 'right' })
      pdf.text(total, margin + 155, yPosition, { align: 'right' })
      
      yPosition += 5

      if (yPosition > pageHeight - 25) {
        pdf.addPage()
        yPosition = margin
        addLogotoPDF(pdf, pageWidth)
        yPosition += 12
      }
    })
  }

  yPosition += 5

  // Total line
  pdf.setDrawColor(139, 69, 19)
  pdf.setLineWidth(0.5)
  pdf.line(margin + 100, yPosition, pageWidth - margin, yPosition)
  yPosition += 4

  pdf.setFont(undefined, 'bold')
  pdf.setFontSize(10)
  const totalFormatted = formatCurrency(totalAmount, 'GHc', 2)
  pdf.text(`TOTAL: ${totalFormatted}`, pageWidth - margin, yPosition, { align: 'right' })
  
  yPosition += 12

  // Signature section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'normal')
  pdf.line(margin, yPosition, margin + 40, yPosition)
  pdf.text('Received By (Signature)', margin + 20, yPosition + 3, { align: 'center' })
  
  pdf.line(pageWidth - margin - 40, yPosition, pageWidth - margin, yPosition)
  pdf.text('Authorized By', pageWidth - margin - 20, yPosition + 3, { align: 'center' })

  return pdf
}

/**
 * Generate Waybill PDF
 */
export function generateWaybillPDF(waybillData: any) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  let yPosition = 20

  // Add logo to PDF
  addLogotoPDF(pdf, pageWidth)

  // Header
  pdf.setFontSize(12)
  pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 6
  pdf.setFontSize(11)
  pdf.text('WAYBILL / DISPATCH NOTE', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 10

  // Waybill Details
  pdf.setFontSize(9)
  pdf.text(`Waybill Number: ${waybillData.form_number}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(waybillData.date_created))}`, 20, yPosition)
  yPosition += 10

  // Dispatch Details
  pdf.text(`Dispatched By: ${waybillData.dispatched_by}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Driver: ${waybillData.driver_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Vehicle: ${waybillData.vehicle}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Recipient: ${waybillData.recipient}`, 20, yPosition)
  yPosition += 10

  // Table Headers
  pdf.setFontSize(8)
  pdf.text('Quantity', 20, yPosition)
  pdf.text('Description', 50, yPosition)
  pdf.text('Remarks', 130, yPosition)
  yPosition += 5

  pdf.line(20, yPosition, 190, yPosition)
  yPosition += 3

  // Table Rows
  if (waybillData.items && waybillData.items.length > 0) {
    waybillData.items.forEach((item: any) => {
      pdf.text(item.quantity?.toString() || '0', 20, yPosition)
      pdf.text((item.description || '').substring(0, 70), 50, yPosition)
      pdf.text((item.remarks || '').substring(0, 50), 130, yPosition)
      yPosition += 5

      if (yPosition > pageHeight - 30) {
        pdf.addPage()
        yPosition = 20
      }
    })
  }

  yPosition += 10

  // Signatures
  pdf.setFontSize(8)
  pdf.line(20, yPosition, 60, yPosition)
  yPosition += 2
  pdf.text('Dispatched By', 20, yPosition)

  pdf.line(120, yPosition - 7, 160, yPosition - 7)
  pdf.text('Received By', 120, yPosition)

  return pdf
}

/**
 * Generate Material Goods Return PDF
 */
export function generateMaterialGoodsReturnPDF(returnData: any) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  let yPosition = 20

  // Add logo to PDF
  addLogotoPDF(pdf, pageWidth)

  // Header
  pdf.setFontSize(12)
  pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 6
  pdf.setFontSize(11)
  pdf.text('MATERIAL GOODS RETURN FORM', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 10

  // Return Details
  pdf.setFontSize(9)
  pdf.text(`Return Number: ${returnData.return_number}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(returnData.return_date))}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Returned By: ${returnData.returned_by_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Location: ${returnData.location_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Reason: ${returnData.reason}`, 20, yPosition)
  yPosition += 10

  // Table Headers
  pdf.setFontSize(8)
  pdf.text('Item Description', 20, yPosition)
  pdf.text('Quantity', 100, yPosition)
  pdf.text('Condition', 130, yPosition)
  pdf.text('Notes', 160, yPosition)
  yPosition += 5

  pdf.line(20, yPosition, 190, yPosition)
  yPosition += 3

  // Table Rows
  if (returnData.items && returnData.items.length > 0) {
    returnData.items.forEach((item: any) => {
      pdf.text((item.description || '').substring(0, 70), 20, yPosition)
      pdf.text((item.quantity || 0).toString(), 100, yPosition)
      pdf.text(item.condition || '', 130, yPosition)
      pdf.text((item.notes || '').substring(0, 25), 160, yPosition)
      yPosition += 5

      if (yPosition > pageHeight - 30) {
        pdf.addPage()
        yPosition = 20
      }
    })
  }

  yPosition += 10

  // Authorization Signature
  pdf.setFontSize(8)
  pdf.line(20, yPosition, 60, yPosition)
  yPosition += 2
  pdf.text('Authorized By (Signature)', 20, yPosition)

  return pdf
}

/**
 * Generate Requisition PDF
 */
export function generateRequisitionPDF(requisitionData: any) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 15
  const contentWidth = pageWidth - (2 * margin)
  let yPosition = margin

  // Header - Logo and title
  addLogotoPDF(pdf, pageWidth)

  yPosition += 12

  // Title Section
  pdf.setFontSize(11)
  pdf.setFont(undefined, 'bold')
  pdf.setTextColor(0, 0, 0)
  pdf.text('CHEMICAL REQUISITION FORM', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 8

  // Requisition Details
  pdf.setFontSize(9)
  pdf.setFont(undefined, 'normal')
  pdf.text(`Requisition No: ${requisitionData.requisition_number || 'N/A'}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(requisitionData.created_at))}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Officer: ${requisitionData.officer_name || 'N/A'} (${requisitionData.officer_rank || 'N/A'})`, margin, yPosition)
  yPosition += 5
  pdf.text(`Department: ${requisitionData.department || 'N/A'}`, margin, yPosition)
  yPosition += 5
  pdf.text(`Status: ${requisitionData.status || 'N/A'}`, margin, yPosition)
  yPosition += 10

  // Table section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'bold')
  
  // Table headers with background
  pdf.setFillColor(220, 220, 220)
  pdf.rect(margin, yPosition - 3, contentWidth, 5, 'F')
  
  pdf.text('Chemical Name', margin + 2, yPosition + 1)
  pdf.text('Quantity', margin + 90, yPosition + 1)
  pdf.text('Unit', margin + 110, yPosition + 1)
  pdf.text('Purpose', margin + 130, yPosition + 1)
  
  yPosition += 7

  // Table rows
  pdf.setFont(undefined, 'normal')
  if (requisitionData.items && requisitionData.items.length > 0) {
    requisitionData.items.forEach((item: any) => {
      const chemicalName = (item.chemical_name || '').substring(0, 80)
      const quantity = (item.quantity || 0).toString()
      const unit = item.unit || ''
      const purpose = (item.purpose || '').substring(0, 50)

      pdf.text(chemicalName, margin + 2, yPosition)
      pdf.text(quantity, margin + 90, yPosition)
      pdf.text(unit, margin + 110, yPosition)
      pdf.text(purpose, margin + 130, yPosition)
      
      yPosition += 5

      if (yPosition > pageHeight - 25) {
        pdf.addPage()
        yPosition = margin
        addLogotoPDF(pdf, pageWidth)
        yPosition += 12
      }
    })
  }

  yPosition += 10

  // Approval Section
  pdf.setFontSize(8)
  pdf.setFont(undefined, 'normal')
  pdf.line(margin, yPosition, margin + 40, yPosition)
  pdf.text('Requested By (Signature)', margin + 20, yPosition + 3, { align: 'center' })
  
  pdf.line(pageWidth - margin - 40, yPosition, pageWidth - margin, yPosition)
  pdf.text('Approved By', pageWidth - margin - 20, yPosition + 3, { align: 'center' })

  return pdf
}

/**
 * Download PDF file
 */
export function downloadPDF(pdf: jsPDF, filename: string) {
  pdf.save(filename)
}
