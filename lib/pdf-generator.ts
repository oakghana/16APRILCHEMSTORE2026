import jsPDF from 'jspdf'
import { formatDateToDDMMYYYY } from '@/lib/date-formatter'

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
 * Generate Chemical Issuance Voucher PDF
 */
export function generateChemicalIssuanceVoucherPDF(voucherData: any) {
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
  pdf.text('STORE ISSUE VOUCHER (ALLOCATED STORE)', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 4

  // Serial Number - positioned in top right, clearly visible
  pdf.setFontSize(9)
  pdf.setFont(undefined, 'bold')
  pdf.text(`Serial No: ${voucherData.voucherNumber || 'N/A'}`, pageWidth - 20, 15, { align: 'right' })
  pdf.setFont(undefined, 'normal')

  yPosition += 8

  // Requisition Details
  pdf.text(`DEPARTMENT: ${voucherData.department}`, 20, yPosition)
  yPosition += 5
  pdf.text(`STATION: ${voucherData.officer_rank}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Issue To: ${voucherData.officer_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Date Issued: ${formatDateToDDMMYYYY(new Date(voucherData.date_issued || new Date()))}`, 20, yPosition)
  yPosition += 10

  // Table Headers
  pdf.setFontSize(8)
  pdf.text('Quantity', 20, yPosition)
  pdf.text('Unit', 50, yPosition)
  pdf.text('Article', 75, yPosition)
  pdf.text('Ledger Folio', 130, yPosition)
  pdf.text('Rate', 155, yPosition)
  pdf.text('Amount GHc', 180, yPosition)
  yPosition += 5

  // Table Divider
  pdf.line(20, yPosition, 190, yPosition)
  yPosition += 3

  // Table Rows
  let totalAmount = 0
  if (voucherData.items && voucherData.items.length > 0) {
    voucherData.items.forEach((item: any) => {
      const itemAmount = (item.quantity_figures || 0) * (item.rate || 0)
      totalAmount += itemAmount

      pdf.text(item.quantity_figures?.toString() || '0', 20, yPosition)
      pdf.text(item.unit || '', 50, yPosition)
      pdf.text((item.description || '').substring(0, 40), 75, yPosition)
      pdf.text(item.ledger_folio || '', 130, yPosition)
      pdf.text((item.rate || 0).toFixed(2), 155, yPosition)
      pdf.text(itemAmount.toFixed(2), 180, yPosition)
      yPosition += 5

      if (yPosition > pageHeight - 30) {
        pdf.addPage()
        yPosition = 20
      }
    })
  }

  yPosition += 5

  // Total
  pdf.setFont(undefined, 'bold')
  pdf.text(`TOTAL: GHc ${totalAmount.toFixed(2)}`, 180, yPosition, { align: 'right' })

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
  let yPosition = 20

  // Header
  pdf.setFontSize(12)
  pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 6
  pdf.setFontSize(11)
  pdf.text('CHEMICAL RECEIPT FORM', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 10

  // Receipt Details
  pdf.setFontSize(9)
  pdf.text(`Receipt Number: ${receiptData.receipt_number}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(receiptData.receipt_date))}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Location: ${receiptData.location_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Supplier: ${receiptData.supplier_name || 'N/A'}`, 20, yPosition)
  yPosition += 10

  // Table Headers
  pdf.setFontSize(8)
  pdf.text('Chemical Name', 20, yPosition)
  pdf.text('Quantity', 80, yPosition)
  pdf.text('Unit', 110, yPosition)
  pdf.text('Unit Price (GHc)', 130, yPosition)
  pdf.text('Total (GHc)', 165, yPosition)
  yPosition += 5

  pdf.line(20, yPosition, 190, yPosition)
  yPosition += 3

  // Table Rows
  let totalAmount = 0
  if (receiptData.items && receiptData.items.length > 0) {
    receiptData.items.forEach((item: any) => {
      const itemTotal = (item.quantity || 0) * (item.unit_price || 0)
      totalAmount += itemTotal

      pdf.text((item.chemical_name || '').substring(0, 55), 20, yPosition)
      pdf.text((item.quantity || 0).toString(), 80, yPosition)
      pdf.text(item.unit || '', 110, yPosition)
      pdf.text((item.unit_price || 0).toFixed(2), 130, yPosition)
      pdf.text(itemTotal.toFixed(2), 165, yPosition)
      yPosition += 5

      if (yPosition > pageHeight - 30) {
        pdf.addPage()
        yPosition = 20
      }
    })
  }

  yPosition += 5

  // Total
  pdf.setFont(undefined, 'bold')
  pdf.text(`TOTAL: GHc ${totalAmount.toFixed(2)}`, 165, yPosition, { align: 'right' })

  yPosition += 15

  // Received By
  pdf.setFont(undefined, 'normal')
  pdf.setFontSize(8)
  pdf.line(20, yPosition, 60, yPosition)
  yPosition += 2
  pdf.text('Received By (Signature)', 20, yPosition)

  pdf.line(120, yPosition - 7, 160, yPosition - 7)
  pdf.text('Authorized By', 120, yPosition)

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
  let yPosition = 20

  // Add logo to PDF
  addLogotoPDF(pdf, pageWidth)

  // Header
  pdf.setFontSize(12)
  pdf.text('QUALITY CONTROL COMPANY LTD (COCOBOD)', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 6
  pdf.setFontSize(11)
  pdf.text('CHEMICAL REQUISITION FORM', pageWidth / 2, yPosition, { align: 'center' })
  yPosition += 10

  // Requisition Details
  pdf.setFontSize(9)
  pdf.text(`Requisition Number: ${requisitionData.requisition_number}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Date: ${formatDateToDDMMYYYY(new Date(requisitionData.created_at))}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Officer Name: ${requisitionData.officer_name}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Officer Rank: ${requisitionData.officer_rank}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Department: ${requisitionData.department}`, 20, yPosition)
  yPosition += 5
  pdf.text(`Status: ${requisitionData.status}`, 20, yPosition)
  yPosition += 10

  // Table Headers
  pdf.setFontSize(8)
  pdf.text('Chemical Name', 20, yPosition)
  pdf.text('Quantity', 90, yPosition)
  pdf.text('Unit', 120, yPosition)
  pdf.text('Purpose', 145, yPosition)
  yPosition += 5

  pdf.line(20, yPosition, 190, yPosition)
  yPosition += 3

  // Table Rows
  if (requisitionData.items && requisitionData.items.length > 0) {
    requisitionData.items.forEach((item: any) => {
      pdf.text((item.chemical_name || '').substring(0, 65), 20, yPosition)
      pdf.text((item.quantity || 0).toString(), 90, yPosition)
      pdf.text(item.unit || '', 120, yPosition)
      pdf.text((item.purpose || '').substring(0, 40), 145, yPosition)
      yPosition += 5

      if (yPosition > pageHeight - 30) {
        pdf.addPage()
        yPosition = 20
      }
    })
  }

  yPosition += 10

  // Approval Section
  pdf.setFontSize(8)
  pdf.line(20, yPosition, 60, yPosition)
  yPosition += 2
  pdf.text('Requested By (Signature)', 20, yPosition)

  pdf.line(120, yPosition - 7, 160, yPosition - 7)
  pdf.text('Approved By', 120, yPosition)

  return pdf
}

/**
 * Download PDF file
 */
export function downloadPDF(pdf: jsPDF, filename: string) {
  pdf.save(filename)
}
