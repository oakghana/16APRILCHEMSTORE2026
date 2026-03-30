"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CheckCircle2, AlertCircle, HelpCircle, MapPin, Users, Zap } from "lucide-react"

interface UserOnboardingProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userRole?: string
  userLocation?: string
  locationRegion?: string
  onNeverShowAgain?: () => void
  onDisableForMonth?: () => void
}

// Role-based workflows with Ghana localization
const ROLE_WORKFLOWS: Record<string, any> = {
  "District Officer": {
    title: "District Officer - Your Workflow",
    icon: MapPin,
    color: "bg-blue-50",
    badgeColor: "bg-blue-100 text-blue-800",
    sections: [
      {
        title: "1. Requesting Chemicals",
        icon: "📋",
        steps: [
          "Visit the 'Requisitions' tab in your dashboard",
          "Click '+ Add Item' to select chemicals you need",
          "Enter quantity needed (e.g., 50 Liters of Glyphosate 480 SL)",
          "Select purpose: 'Immediate Use' or 'Another Store'",
          "Submit for approval - Regional Manager will review",
          "Monitor status in 'My Requisitions' section",
        ],
        tips: [
          "✓ Always include works order number if available",
          "✓ Be specific about chemical name and batch requirements",
          "✓ Submit early to avoid delays in approval",
        ],
      },
      {
        title: "2. Receiving Approved Chemicals",
        icon: "📦",
        steps: [
          "Once approved, chemicals will be issued from Central Store",
          "Receive notification when ready for collection",
          "Generate waybill/receipt from the issuance slip",
          "Confirm receipt in the system - stock will update",
          "Store chemicals according to safety guidelines",
          "Keep receipt for audit trail",
        ],
        tips: [
          "✓ Check chemical condition before accepting",
          "✓ Verify batch numbers match the requisition",
          "✓ Document any damages or discrepancies",
        ],
      },
      {
        title: "3. Reporting Chemical Usage",
        icon: "✏️",
        steps: [
          "Log daily usage in 'Usage & Monitoring' tab",
          "Record: chemical name, quantity used, area treated, date",
          "Submit for supervisor approval if required",
          "System tracks stock automatically",
          "Usage reports help with restocking forecasts",
        ],
        tips: [
          "✓ Record usage same day for accuracy",
          "✓ Include effectiveness rating (1-5)",
          "✓ Supervisor approval needed for some chemicals",
        ],
      },
      {
        title: "4. Good Returns Process",
        icon: "🔄",
        steps: [
          "If chemicals are surplus or expired, request 'Goods Return'",
          "Complete return form with: reason, quantity, condition",
          "Regional Manager approves the return",
          "HO Executive provides final approval",
          "Chemicals returned to Central Store",
          "Credit is applied to your store account",
        ],
        tips: [
          "✓ Include reason: 'Expired', 'Surplus', 'Defective', etc.",
          "✓ Document chemical condition (Excellent, Good, Fair, Poor)",
          "✓ Returns help maintain healthy inventory",
        ],
      },
    ],
  },

  "Regional Manager": {
    title: "Regional Manager - Your Approval Authority",
    icon: Users,
    color: "bg-green-50",
    badgeColor: "bg-green-100 text-green-800",
    sections: [
      {
        title: "1. Approving Chemical Requisitions",
        icon: "✅",
        steps: [
          "Check 'Pending Approvals' on your dashboard",
          "Review each requisition from your region",
          "Verify: quantity is reasonable, purpose is valid",
          "Check if requester's location has available budget",
          "Approve or reject with comments",
          "Forward approved requisitions to HO Executive",
        ],
        tips: [
          "✓ Look for unusual quantities (excessive or too little)",
          "✓ Reject if outside approved regional budget",
          "✓ Add comments to help Central Store prioritize",
        ],
      },
      {
        title: "2. Monitoring Regional Stock Levels",
        icon: "📊",
        steps: [
          "View 'Regional Stock Status' dashboard",
          "Monitor each location's current vs. minimum stock",
          "Alert locations when stock is getting low",
          "Recommend restocking from Central Store",
          "Review usage trends to forecast needs",
        ],
        tips: [
          "✓ Proactive monitoring prevents stockouts",
          "✓ Encourage early restocking requests",
          "✓ Flag unusual usage patterns",
        ],
      },
      {
        title: "3. Approving Goods Returns",
        icon: "🔄",
        steps: [
          "Review return requests from your district officers",
          "Verify quantity and condition match claims",
          "Check if return reason is valid (expired, surplus, etc.)",
          "Approve or request additional documentation",
          "Forward approved returns to HO for final sign-off",
        ],
        tips: [
          "✓ Returns help free up storage space",
          "✓ Verify expiry dates match stated returns",
          "✓ Document condition for financial adjustments",
        ],
      },
    ],
  },

  "HO Executive": {
    title: "HO Executive - System-Wide Oversight",
    icon: Zap,
    color: "bg-purple-50",
    badgeColor: "bg-purple-100 text-purple-800",
    sections: [
      {
        title: "1. Final Requisition Approvals",
        icon: "⚡",
        steps: [
          "Review all regional requisitions forwarded by managers",
          "Verify budget allocation across all regions",
          "Check Central Store inventory capacity",
          "Approve or query with Regional Manager",
          "Approved requisitions go to Central Storekeeper for issuance",
          "Track approval metrics and bottlenecks",
        ],
        tips: [
          "✓ Ensure budget fairness across regions",
          "✓ Track approval turnaround time",
          "✓ Monitor for approval bottlenecks",
        ],
      },
      {
        title: "2. Approving Goods Returns",
        icon: "💼",
        steps: [
          "Review return approvals from Regional Managers",
          "Verify all documentation is complete",
          "Check for fraud or unusual patterns",
          "Approve for credit adjustment",
          "Notify Finance for accounting entries",
          "Central Store processes physical return",
        ],
        tips: [
          "✓ This is final approval - check carefully",
          "✓ Returns must be documented with dates and signatures",
          "✓ Large returns need special review",
        ],
      },
      {
        title: "3. System Administration",
        icon: "🔧",
        steps: [
          "Monitor overall system health and response times",
          "Review audit trails for compliance",
          "Generate monthly requisition and return reports",
          "Identify bottlenecks in approval workflow",
          "Manage system-wide settings and configurations",
        ],
        tips: [
          "✓ Monthly reviews improve process efficiency",
          "✓ Track metrics: approval time, return rate",
          "✓ Address bottlenecks proactively",
        ],
      },
    ],
  },

  "Head Office Central Stores Keeper": {
    title: "HO Storekeeper - Chemical Issuance Control",
    icon: MapPin,
    color: "bg-orange-50",
    badgeColor: "bg-orange-100 text-orange-800",
    sections: [
      {
        title: "1. Processing Approved Requisitions",
        icon: "📦",
        steps: [
          "Check 'Pending Issuance' tab daily",
          "Verify chemical availability in Central Store",
          "Pick chemicals matching batch numbers if specific",
          "Generate Store Issue Voucher (SIV/Form 4)",
          "Prepare for collection or arrange transport",
          "Update stock levels in system",
        ],
        tips: [
          "✓ Always verify batch number matches requisition",
          "✓ Check expiry dates - don't issue near-expiry stock",
          "✓ SIV must be signed by both you and collector",
        ],
      },
      {
        title: "2. Managing Central Store Stock",
        icon: "📊",
        steps: [
          "Monitor all chemical stock levels daily",
          "Alert management if stock falls below minimum",
          "Plan restocking from suppliers",
          "Conduct periodic inventory audits",
          "Maintain safety standards in storage",
          "Track 'goods in' from suppliers and 'goods out' to regions",
        ],
        tips: [
          "✓ Keep chemicals organized by category and expiry",
          "✓ First In, First Out (FIFO) principle",
          "✓ Maintain safety data sheets (SDS) accessible",
        ],
      },
      {
        title: "3. Receiving Goods Returns",
        icon: "🔄",
        steps: [
          "Verify returned chemicals match documentation",
          "Check condition and expiry dates",
          "Accept returns only with proper authorization",
          "Update system to reflect returned quantity",
          "Store returned items separately or dispose safely",
          "Notify Finance for credit adjustment",
        ],
        tips: [
          "✓ Reject returns without proper SIV/documentation",
          "✓ Report any damaged packaging",
          "✓ Damaged stock requires supervisor approval",
        ],
      },
    ],
  },

  "Audit Inspector": {
    title: "Audit Inspector - Quality Verification",
    icon: HelpCircle,
    color: "bg-red-50",
    badgeColor: "bg-red-100 text-red-800",
    sections: [
      {
        title: "1. Chemical Batch Inspections",
        icon: "🔍",
        steps: [
          "Review 'Batch Inspection' tab for pending items",
          "Perform physical inspection of chemical batches",
          "Check: packaging integrity, labels, expiry dates",
          "Rate condition: Excellent, Good, Fair, Poor",
          "Document any discrepancies or issues",
          "Submit findings - must match other departments' reports",
        ],
        tips: [
          "✓ Coordinate with Procurement, Security, User Dept",
          "✓ All departments must inspect same batch",
          "✓ Discrepancies between departments escalate",
        ],
      },
      {
        title: "2. Audit Trail Review",
        icon: "📋",
        steps: [
          "Review all requisition approvals for compliance",
          "Check signature and authorization completeness",
          "Verify amounts, dates, and approval sequence",
          "Flag unauthorized or irregular approvals",
          "Generate compliance reports monthly",
          "Recommend process improvements",
        ],
        tips: [
          "✓ Spot-check random requisitions",
          "✓ Ensure all approvals have timestamps",
          "✓ Review for unauthorized budget overruns",
        ],
      },
    ],
  },
}

export function UserOnboardingWorkflow({
  open,
  onOpenChange,
  userRole = "Unknown",
  userLocation = "Central Store",
  locationRegion = "National",
  onNeverShowAgain,
  onDisableForMonth,
}: UserOnboardingProps) {
  const [expandedStep, setExpandedStep] = useState<number | null>(0)
  const workflow = ROLE_WORKFLOWS[userRole] || ROLE_WORKFLOWS["District Officer"]
  const Icon = workflow.icon

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${workflow.color} flex items-center justify-center`}>
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-lg">{workflow.title}</DialogTitle>
              <DialogDescription className="flex items-center gap-3 mt-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    <span className="font-medium">Location:</span>
                    <Badge variant="outline" className="ml-1">{userLocation || "Central Store"}</Badge>
                  </span>
                </div>
                <span className="text-muted-foreground">•</span>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    <span className="font-medium">Region:</span>
                    <Badge variant="outline" className="ml-1">{locationRegion || "National"}</Badge>
                  </span>
                </div>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs defaultValue="overview" className="w-full mt-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="overview">Quick Start</TabsTrigger>
            <TabsTrigger value="details">Detailed Workflow</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4 mt-4">
            <div className="grid gap-3">
              {workflow.sections.slice(0, 2).map((section: any, idx: number) => (
                <Card key={idx} className={`border-l-4 border-l-primary`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{section.icon}</span>
                      <CardTitle className="text-base">{section.title}</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <ul className="text-sm space-y-1">
                      {section.steps.slice(0, 3).map((step: string, sidx: number) => (
                        <li key={sidx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-600 shrink-0" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="details" className="space-y-3 mt-4">
            {workflow.sections.map((section: any, idx: number) => (
              <Card
                key={idx}
                className="cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => setExpandedStep(expandedStep === idx ? null : idx)}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{section.icon}</span>
                      <CardTitle className="text-base">{section.title}</CardTitle>
                    </div>
                    <span className="text-xl">{expandedStep === idx ? "▼" : "▶"}</span>
                  </div>
                </CardHeader>

                {expandedStep === idx && (
                  <CardContent className="space-y-4 pt-4 border-t">
                    <div>
                      <h4 className="font-semibold text-sm mb-2">Steps:</h4>
                      <ol className="space-y-2 text-sm">
                        {section.steps.map((step: string, sidx: number) => (
                          <li key={sidx} className="flex items-start gap-2">
                            <span className="font-semibold text-primary min-w-6">{sidx + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="bg-blue-50 border border-blue-200 rounded p-3">
                      <div className="flex gap-2">
                        <AlertCircle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-semibold text-sm text-blue-900">Pro Tips:</p>
                          {section.tips?.map((tip: string, tidx: number) => (
                            <p key={tidx} className="text-sm text-blue-800">
                              {tip}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                )}
              </Card>
            ))}
          </TabsContent>
        </Tabs>

        <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="flex gap-2">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-amber-900">QCC CHEMSTORE USAGE GUIDELINE:</p>
              <p className="text-amber-800 mt-1">
                All requisitions follow QCC protocols. Ensure all signatories are present, approvals are documented, and
                batches are inspected by all required departments before issuance. Compliance with this workflow protects
                inventory integrity and ensures proper governance.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-6 pt-4 border-t border-gray-100">
          <div className="flex gap-2">
            {onDisableForMonth && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  onDisableForMonth()
                  onOpenChange(false)
                }}
              >
                Disable for 1 month
              </Button>
            )}
            {onNeverShowAgain && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  onNeverShowAgain()
                  onOpenChange(false)
                }}
              >
                Never show again
              </Button>
            )}
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button onClick={() => onOpenChange(false)}>Start Working</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
