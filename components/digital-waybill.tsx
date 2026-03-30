"use client"

import { useState, useRef } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Printer, Download, FileText, Truck, User, MapPin, Calendar, Package } from "lucide-react"
import { format } from "date-fns"

interface WaybillItem {
  quantity: number
  description: string
  remarks?: string
}

interface DigitalWaybillProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: (waybillData: WaybillFormData) => void
  requisitionNumber: string
  destinationStore: string
  destinationRegion: string
  items: WaybillItem[]
  issuedBy: string
  issuedByName: string
}

export interface WaybillFormData {
  qcSerialNo: string
  vehicleNumber: string
  driverName: string
  transportedBy: string
  remarks: string[]
  date: string
}

export function DigitalWaybill({
  open,
  onOpenChange,
  onComplete,
  requisitionNumber,
  destinationStore,
  destinationRegion,
  items,
  issuedBy,
  issuedByName,
}: DigitalWaybillProps) {
  const [vehicleNumber, setVehicleNumber] = useState("")
  const [driverName, setDriverName] = useState("")
  const [transportedBy, setTransportedBy] = useState("")
  const [itemRemarks, setItemRemarks] = useState<string[]>(items.map(item => item.remarks || ""))
  const [isSubmitting, setIsSubmitting] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)

  // Generate QC Serial Number (auto-generated based on timestamp + random)
  const generateQCSerialNo = () => {
    const timestamp = Date.now().toString().slice(-6)
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0')
    return `QC${timestamp}${random}`
  }

  const [qcSerialNo] = useState(() => generateQCSerialNo())
  const today = format(new Date(), "dd MMM yyyy")

  const handleSubmit = async () => {
    if (!vehicleNumber.trim() || !driverName.trim()) {
      return
    }

    setIsSubmitting(true)
    try {
      const waybillData: WaybillFormData = {
        qcSerialNo,
        vehicleNumber: vehicleNumber.trim(),
        driverName: driverName.trim(),
        transportedBy: transportedBy.trim() || vehicleNumber.trim(),
        remarks: itemRemarks,
        date: new Date().toISOString(),
      }
      
      await onComplete(waybillData)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePrint = () => {
    const printContent = printRef.current
    if (!printContent) return

    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Waybill - ${qcSerialNo}</title>
          <style>
            @page { size: A4; margin: 15mm; }
            body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.4; }
            .header { text-align: center; margin-bottom: 20px; }
            .header h1 { font-size: 16pt; font-weight: bold; margin: 0; }
            .header h2 { font-size: 14pt; font-weight: bold; margin: 5px 0; text-decoration: underline; }
            .header p { margin: 3px 0; font-size: 11pt; }
            .serial { font-size: 12pt; margin-top: 5px; }
            .details { margin: 15px 0; }
            .details-row { display: flex; margin-bottom: 8px; }
            .details-label { width: 180px; }
            .details-value { flex: 1; border-bottom: 1px dotted #000; padding-left: 5px; }
            table { width: 100%; border-collapse: collapse; margin: 15px 0; }
            th, td { border: 1px solid #000; padding: 8px; text-align: left; }
            th { background: #f0f0f0; font-weight: bold; }
            .signatures { display: flex; justify-content: space-between; margin-top: 30px; }
            .signature-box { width: 45%; }
            .signature-line { border-bottom: 1px solid #000; height: 40px; margin-bottom: 5px; }
            .signature-label { font-size: 10pt; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>QUALITY CONTROL DIVISION</h1>
            <p>(COCOBOD)</p>
            <p>P. O. BOX M 54, Accra</p>
            <h2>WAY - BILL</h2>
            <p class="serial">QC ${qcSerialNo}</p>
          </div>
          
          <div class="details">
            <div class="details-row">
              <span class="details-label">To:</span>
              <span class="details-value">${destinationStore}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Date:</span>
              <span class="details-value">${today}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Please receive the following Items/Spares Per:</span>
              <span class="details-value">${requisitionNumber}</span>
            </div>
            <div class="details-row">
              <span class="details-label">Vehicle:</span>
              <span class="details-value">${vehicleNumber}</span>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th style="width: 80px;">Quantity</th>
                <th>Description</th>
                <th style="width: 150px;">Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((item, idx) => `
                <tr>
                  <td>${item.quantity}</td>
                  <td>${item.description}</td>
                  <td>${itemRemarks[idx] || ''}</td>
                </tr>
              `).join('')}
              ${Array(Math.max(0, 10 - items.length)).fill(0).map(() => `
                <tr>
                  <td>&nbsp;</td>
                  <td>&nbsp;</td>
                  <td>&nbsp;</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          
          <div class="signatures">
            <div class="signature-box">
              <div class="signature-line"></div>
              <div class="signature-label">Despatched by: ${issuedByName}</div>
            </div>
            <div class="signature-box">
              <div class="signature-line"></div>
              <div class="signature-label">Received by</div>
            </div>
          </div>
          
          <div class="signatures" style="margin-top: 20px;">
            <div class="signature-box">
              <div class="signature-line">${driverName}</div>
              <div class="signature-label">Driver's Name</div>
            </div>
            <div class="signature-box">
              <div class="signature-line">${transportedBy || vehicleNumber}</div>
              <div class="signature-label">Transported by</div>
            </div>
          </div>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }

  const isValid = vehicleNumber.trim() && driverName.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Digital Waybill
          </DialogTitle>
          <DialogDescription>
            Complete the waybill details for chemical transport to regional store. All required fields must be filled before issuing.
          </DialogDescription>
        </DialogHeader>

        <div ref={printRef} className="space-y-4">
          {/* Header Section */}
          <Card className="border-2 border-primary/20">
            <CardHeader className="py-3 text-center bg-muted/50">
              <CardTitle className="text-lg font-bold">QUALITY CONTROL DIVISION</CardTitle>
              <p className="text-sm text-muted-foreground">(COCOBOD)</p>
              <p className="text-sm text-muted-foreground">P. O. BOX M 54, Accra</p>
              <div className="mt-2">
                <Badge variant="outline" className="text-base font-bold px-4 py-1">
                  WAY - BILL
                </Badge>
              </div>
              <p className="text-sm font-mono mt-2">QC {qcSerialNo}</p>
            </CardHeader>
          </Card>

          {/* Recipient Details */}
          <Card>
            <CardContent className="pt-4 space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <Label className="font-medium">To:</Label>
                  <span className="text-sm">{destinationStore}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <Label className="font-medium">Date:</Label>
                  <span className="text-sm">{today}</span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <Label className="font-medium">Please receive the following Items/Spares Per:</Label>
                <Badge variant="secondary">{requisitionNumber}</Badge>
              </div>

              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor="vehicle" className="font-medium">Vehicle Number:</Label>
                <Input
                  id="vehicle"
                  placeholder="Enter vehicle registration number"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  className="max-w-xs"
                  required
                />
                {!vehicleNumber.trim() && <span className="text-xs text-destructive">*Required</span>}
              </div>
            </CardContent>
          </Card>

          {/* Items Table */}
          <Card>
            <CardHeader className="py-2">
              <CardTitle className="text-sm font-medium">Items Being Transported</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Qty</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-48">Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{item.quantity}</TableCell>
                      <TableCell>{item.description}</TableCell>
                      <TableCell>
                        <Input
                          placeholder="Optional remarks"
                          value={itemRemarks[idx] || ""}
                          onChange={(e) => {
                            const newRemarks = [...itemRemarks]
                            newRemarks[idx] = e.target.value
                            setItemRemarks(newRemarks)
                          }}
                          className="h-8 text-sm"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Signatures / Accountability */}
          <Card>
            <CardHeader className="py-2">
              <CardTitle className="text-sm font-medium">Transport & Accountability</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="despatched" className="text-sm font-medium">Despatched By</Label>
                  <Input
                    id="despatched"
                    value={issuedByName}
                    disabled
                    className="bg-muted"
                  />
                  <p className="text-xs text-muted-foreground">Head Office Central Store Keeper</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Received By</Label>
                  <Input
                    value="(Regional Store Keeper - will sign on receipt)"
                    disabled
                    className="bg-muted text-sm"
                  />
                  <p className="text-xs text-muted-foreground">Digital signature on receipt</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="driver" className="text-sm font-medium flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Driver&apos;s Name
                  </Label>
                  <Input
                    id="driver"
                    placeholder="Enter driver's full name"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    required
                  />
                  {!driverName.trim() && <span className="text-xs text-destructive">*Required</span>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="transported" className="text-sm font-medium flex items-center gap-2">
                    <Truck className="h-4 w-4" />
                    Transported By
                  </Label>
                  <Input
                    id="transported"
                    placeholder="Vehicle / driver details (optional)"
                    value={transportedBy}
                    onChange={(e) => setTransportedBy(e.target.value)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between pt-4 border-t">
          <Button variant="outline" onClick={handlePrint} disabled={!isValid}>
            <Printer className="h-4 w-4 mr-2" />
            Print Waybill
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmit} 
              disabled={!isValid || isSubmitting}
              className="min-w-32"
            >
              {isSubmitting ? "Processing..." : "Complete Issuance"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
