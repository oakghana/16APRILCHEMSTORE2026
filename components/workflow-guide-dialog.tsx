"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  ClipboardList,
  ArrowRightLeft,
  Globe,
  Search,
  PackageCheck,
  Inbox,
  ChevronRight,
  ArrowRight,
  CheckCircle2,
  Info,
  Bell,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface WorkflowGuideDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const NAV_ITEMS = [
  { id: "overview",           label: "Overview",                  icon: Info },
  { id: "requisition",        label: "Chemical Requisition",      icon: ClipboardList },
  { id: "district-transfer",  label: "District Transfer",         icon: ArrowRightLeft },
  { id: "regional-transfer",  label: "Regional Transfer",         icon: Globe },
  { id: "batch-inspection",   label: "Batch Inspection",          icon: Search },
  { id: "issuance",           label: "Issuance",                  icon: PackageCheck },
  { id: "receipt",            label: "Receipt",                   icon: Inbox },
]

/* ─────────────────── small reusable pieces ─────────────────── */

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">{children}</h3>
}

function StepChain({ steps }: { steps: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {i + 1}
            </span>
            {step}
          </span>
          {i < steps.length - 1 && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        </div>
      ))}
    </div>
  )
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-4 py-3 border-b border-border last:border-0">
      <span className="text-xs font-medium text-muted-foreground self-start pt-0.5">{label}</span>
      <div className="text-sm text-foreground">{children}</div>
    </div>
  )
}

function StockBadge({ direction }: { direction: "deduct" | "add" | "none" }) {
  if (direction === "deduct") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
      <TrendingDown className="h-3 w-3" /> Deducted from source
    </span>
  )
  if (direction === "add") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
      <TrendingUp className="h-3 w-3" /> Added to destination
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      No stock movement (batch lock only)
    </span>
  )
}

function NotificationBadge({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
      <Bell className="h-3 w-3" /> {text}
    </span>
  )
}

function RolePill({ name, variant = "default" }: { name: string; variant?: "initiator" | "approver" | "default" }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "text-xs font-normal",
        variant === "initiator" && "border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:text-amber-300",
        variant === "approver" && "border-green-400 bg-green-50 text-green-800 dark:bg-green-900/20 dark:text-green-300",
      )}
    >
      {name}
    </Badge>
  )
}

/* ─────────────────── summary table ─────────────────── */

const SUMMARY_ROWS = [
  {
    workflow: "Chemical Requisition",
    initiators: ["District Staff / District SK", "Regional Staff / Regional SK", "HO Staff / HO Central SK"],
    approvers: [
      "1. Regional Manager (source) → Regional SK",
      "2. District Officer → District SK",
      "3. HO Executive → HO Accounts Head → HO Central SK",
    ],
    stock: "none",
    notification: "At every approval stage",
  },
  {
    workflow: "District Transfer",
    initiators: ["District Store Keeper"],
    approvers: ["District Officer (source district)"],
    stock: "deduct",
    notification: "Both approval and rejection",
  },
  {
    workflow: "Regional Transfer",
    initiators: ["Regional Store Keeper"],
    approvers: ["Regional Manager (source) → HO Executive → HO Accounts Head"],
    stock: "deduct",
    notification: "At all approval stages",
  },
  {
    workflow: "Batch Inspection",
    initiators: ["HO Store Keeper", "HO Accounts Head"],
    approvers: ["HO Executive → HO Accounts Head"],
    stock: "none",
    notification: "Entire inspection team notified on creation",
  },
  {
    workflow: "Issuance",
    initiators: ["Store Keeper"],
    approvers: ["Self-approved"],
    stock: "deduct",
    notification: "Requester notified on confirmation",
  },
  {
    workflow: "Receipt",
    initiators: ["HO Store Keeper", "HO Accounts Head"],
    approvers: ["Self-approved"],
    stock: "add",
    notification: "Notification on save",
  },
]

/* ─────────────────── content sections ─────────────────── */

function OverviewSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Workflow Overview</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          This guide describes every approval workflow in QCC CHEMSTORE — who initiates each process, who approves it,
          how stock levels are affected, and when notifications are sent.
        </p>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex items-center gap-2 text-xs">
          <RolePill name="Initiator" variant="initiator" />
          <span className="text-muted-foreground">= who starts the process</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <RolePill name="Approver" variant="approver" />
          <span className="text-muted-foreground">= who approves / rejects</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">= flows to next approver</span>
        </div>
      </div>

      {/* Summary table */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Workflow</th>
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Initiator(s)</th>
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Approver Chain</th>
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Stock</th>
              <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Notify</th>
            </tr>
          </thead>
          <tbody>
            {SUMMARY_ROWS.map((row, i) => (
              <tr key={i} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">{row.workflow}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {row.initiators.map((r) => <RolePill key={r} name={r} variant="initiator" />)}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {Array.isArray(row.approvers) && row.approvers.length > 1 ? (
                    <ol className="list-decimal list-inside space-y-0.5">
                      {row.approvers.map((a, i) => <li key={i}>{a}</li>)}
                    </ol>
                  ) : (
                    Array.isArray(row.approvers) ? row.approvers[0] : row.approvers
                  )}
                </td>
                <td className="px-4 py-3">
                  <StockBadge direction={row.stock as any} />
                </td>
                <td className="px-4 py-3">
                  <CheckCircle2 className={cn("h-4 w-4", row.notification ? "text-green-500" : "text-muted-foreground")} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function RequisitionSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Chemical Requisition</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Used to request chemicals from a store. The approval chain has three paths depending on whether the requester is District-based, Regional-based, or Head Office-based.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-xs text-muted-foreground w-20 shrink-0">Chain 1:</span>
              <RolePill name="District Staff" variant="initiator" />
              <RolePill name="District Store Keeper" variant="initiator" />
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-xs text-muted-foreground w-20 shrink-0">Chain 2:</span>
              <RolePill name="Regional Staff" variant="initiator" />
              <RolePill name="Regional Store Keeper" variant="initiator" />
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-xs text-muted-foreground w-20 shrink-0">Chain 3:</span>
              <RolePill name="Head Office Staff" variant="initiator" />
              <RolePill name="HO Central Store Keeper" variant="initiator" />
            </div>
          </div>
        </InfoRow>
        <InfoRow label="Stock change">
          <StockBadge direction="none" />
          <p className="mt-1 text-xs text-muted-foreground">Stock does not move during approval. Movement happens only on Issuance.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <NotificationBadge text="Sent at every approval stage" />
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Chain 1 — District Requester</SectionTitle>
        <StepChain steps={["Regional Manager (source region)", "Regional SK (source region)", "District Officer (source district)", "District SK (source district)", "HO Executive", "HO Accounts Head", "HO Central SK"]} />
        <p className="text-xs text-muted-foreground">
          District Staff or District SK requisitions travel up through the Regional Manager, then down to the District Officer and District SK, before reaching HO for final sign-off.
        </p>
      </div>

      <div className="h-px bg-border" />

      <div className="space-y-4">
        <SectionTitle>Chain 2 — Regional Requester</SectionTitle>
        <StepChain steps={["Regional Manager (source region)", "Regional SK (source region)", "HO Executive", "HO Accounts Head", "HO Central SK"]} />
        <p className="text-xs text-muted-foreground">
          Regional Staff or Regional SK requisitions skip the district layer and go from Regional Manager directly to HO for approval.
        </p>
      </div>

      <div className="h-px bg-border" />

      <div className="space-y-4">
        <SectionTitle>Chain 3 — Head Office Requester</SectionTitle>
        <StepChain steps={["HO Executive", "HO Accounts Head", "HO Central Store Keeper"]} />
        <p className="text-xs text-muted-foreground">
          HO-based staff bypass the regional chain and go directly to HO Executive, then Accounts Head, then HO Central Store Keeper for final issuance.
        </p>
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>All requisitions start with status <strong>Pending</strong>.</li>
          <li>Each approver is notified via the notification system when it is their turn.</li>
          <li>Any approver can reject — the creator is notified immediately with the reason.</li>
          <li>No stock moves until the Store Keeper confirms issuance at the final step.</li>
        </ul>
      </div>
    </div>
  )
}

function DistrictTransferSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">District Stock Transfer</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Transfers chemical stock from one district to another within the same region. The District Officer at the source district is the sole approver.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <RolePill name="District Store Keeper" variant="initiator" />
        </InfoRow>
        <InfoRow label="Approver">
          <RolePill name="District Officer (source district)" variant="approver" />
          <p className="mt-1 text-xs text-muted-foreground">Only the District Officer at the district the stock is leaving from can approve.</p>
        </InfoRow>
        <InfoRow label="Stock change">
          <div className="flex flex-wrap gap-2">
            <StockBadge direction="deduct" />
            <StockBadge direction="add" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Stock is deducted from the source district and added to the destination district immediately on approval.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <div className="flex flex-wrap gap-2">
            <NotificationBadge text="District Officer notified on creation" />
            <NotificationBadge text="Creator notified on approval or rejection" />
          </div>
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Approval Flow</SectionTitle>
        <StepChain steps={["District SK creates transfer", "District Officer (source) reviews", "Approved → stock moves"]} />
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>Transfer must be within the same region (use Regional Transfer for cross-region).</li>
          <li>Stock deduction uses <strong>Math.max(0, stock - quantity)</strong> — cannot go negative.</li>
          <li>If rejected, the District SK is notified with the rejection reason. No stock moves.</li>
        </ul>
      </div>
    </div>
  )
}

function RegionalTransferSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Regional Stock Transfer</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Transfers chemical stock between two different regions. Requires multi-stage approval from Regional Manager through to HO Accounts Head before stock moves.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <RolePill name="Regional Store Keeper" variant="initiator" />
        </InfoRow>
        <InfoRow label="Approval chain">
          <StepChain steps={["Regional Manager (source)", "HO Executive", "HO Accounts Head"]} />
          <p className="mt-2 text-xs text-muted-foreground">Stock only moves after the final approval by HO Accounts Head.</p>
        </InfoRow>
        <InfoRow label="Who can view (read-only)">
          <div className="flex flex-wrap gap-1">
            <RolePill name="HO Central Store Keeper" />
            <RolePill name="HO Executive" />
            <RolePill name="Admin" />
          </div>
        </InfoRow>
        <InfoRow label="Stock change">
          <div className="flex flex-wrap gap-2">
            <StockBadge direction="deduct" />
            <StockBadge direction="add" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Deducted from source region, added to destination region only on final (HO Accounts Head) approval.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <NotificationBadge text="Sent at each approval stage, and to creator on final outcome" />
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Approval Flow</SectionTitle>
        <StepChain steps={["Regional SK creates", "Regional Manager approves", "HO Executive approves", "HO Accounts Head approves → stock moves"]} />
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>Each approver sees a notification when it is their turn in the chain.</li>
          <li>Any rejection at any stage stops the process and notifies the creator with the reason.</li>
          <li>Stock deducted from the first district in the source region with available quantity.</li>
          <li>Stock added to the regional store location of the destination region.</li>
        </ul>
      </div>
    </div>
  )
}

function BatchInspectionSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Batch Inspection</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Locks selected chemical batches for quality inspection. No stock moves — batches are flagged as under inspection and cannot be transferred until inspection is complete.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <div className="flex flex-wrap gap-1">
            <RolePill name="HO Central Store Keeper" variant="initiator" />
            <RolePill name="HO Accounts Head" variant="initiator" />
          </div>
        </InfoRow>
        <InfoRow label="Approval chain">
          <StepChain steps={["HO Executive", "HO Accounts Head"]} />
        </InfoRow>
        <InfoRow label="Stock change">
          <StockBadge direction="none" />
          <p className="mt-1 text-xs text-muted-foreground">Batches are locked (inspection status set), but no quantity changes occur.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <NotificationBadge text="Entire inspection team notified on dashboard when inspection is created" />
          <p className="mt-1 text-xs text-muted-foreground">HO Executive, HO Accounts Head, and HO Central Store Keeper all receive dashboard notifications.</p>
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Approval Flow</SectionTitle>
        <StepChain steps={["HO SK / HO Accounts Head creates inspection", "Batches locked immediately", "HO Executive reviews", "HO Accounts Head confirms"]} />
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>Batches under inspection cannot be included in transfer requests.</li>
          <li>HO Storekeeper can edit issuance records until inspection is completed.</li>
          <li>Inspection only applies to <strong>Nsawam Stores</strong> batches.</li>
        </ul>
      </div>
    </div>
  )
}

function IssuanceSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Issuance</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Issuing chemicals from a store to a requester. Self-approved — the Store Keeper confirms and stock is deducted immediately. No external approval required.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <RolePill name="Store Keeper" variant="initiator" />
        </InfoRow>
        <InfoRow label="Approval">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-2.5 py-1 text-xs font-medium text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Self-approved — no external approver needed
          </span>
        </InfoRow>
        <InfoRow label="Stock change">
          <StockBadge direction="deduct" />
          <p className="mt-1 text-xs text-muted-foreground">Stock is deducted from the issuing store&apos;s inventory immediately on issuance confirmation.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <NotificationBadge text="Requester notified upon issuance confirmation" />
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Issuance Flow</SectionTitle>
        <StepChain steps={["Store Keeper opens Issuance tab", "Selects chemical & quantity", "Confirms issuance", "Stock deducted — requester notified"]} />
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>Issuance is against an approved chemical requisition.</li>
          <li>Cannot issue more than available stock (quantity is capped).</li>
          <li>HO Storekeeper can edit issuance records while batch inspection is not completed.</li>
        </ul>
      </div>
    </div>
  )
}

function ReceiptSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Receipt (Store Receipt Voucher)</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Recording the receipt of chemicals into a store. Self-approved — saving the voucher immediately adds the quantities to stock. No external approval required.
        </p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <InfoRow label="Who can initiate">
          <div className="flex flex-wrap gap-1">
            <RolePill name="HO Central Store Keeper" variant="initiator" />
            <RolePill name="HO Accounts Head" variant="initiator" />
          </div>
        </InfoRow>
        <InfoRow label="Approval">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-2.5 py-1 text-xs font-medium text-green-700 dark:text-green-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Self-approved — stock updates immediately on save
          </span>
        </InfoRow>
        <InfoRow label="Stock change">
          <StockBadge direction="add" />
          <p className="mt-1 text-xs text-muted-foreground">Each line item in the voucher adds its quantity to the store&apos;s stock for the matching chemical.</p>
        </InfoRow>
        <InfoRow label="Notifications">
          <NotificationBadge text="Storekeeper receives confirmation notification on save" />
        </InfoRow>
      </div>

      <div className="space-y-4">
        <SectionTitle>Receipt Flow</SectionTitle>
        <StepChain steps={["HO Storekeeper opens Receipt tab", "Fills voucher with received items", "Saves voucher", "Stock added — notification sent"]} />
      </div>

      <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 space-y-1.5">
        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Key rules</p>
        <ul className="text-xs text-amber-700 dark:text-amber-400 space-y-1 list-disc list-inside">
          <li>Chemicals on the voucher must already exist in the system to update stock.</li>
          <li>Voucher number is auto-generated and must be unique.</li>
          <li>Draft vouchers can be saved and completed later before submitting.</li>
        </ul>
      </div>
    </div>
  )
}

const SECTION_MAP: Record<string, React.ComponentType> = {
  overview:           OverviewSection,
  requisition:        RequisitionSection,
  "district-transfer":  DistrictTransferSection,
  "regional-transfer":  RegionalTransferSection,
  "batch-inspection": BatchInspectionSection,
  issuance:           IssuanceSection,
  receipt:            ReceiptSection,
}

/* ─────────────────── main component ─────────────────── */

export function WorkflowGuideDialog({ open, onOpenChange }: WorkflowGuideDialogProps) {
  const [activeSection, setActiveSection] = useState("overview")
  const ActiveSection = SECTION_MAP[activeSection]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl h-[90vh] p-0 gap-0 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 shrink-0">
          <div>
            <DialogTitle className="text-base font-semibold text-foreground">
              QCC CHEMSTORE — Workflow Guide
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              Approval chains, stock rules, and notification routing for every workflow
            </p>
          </div>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body — sidebar + content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left sidebar nav */}
          <nav className="w-52 shrink-0 border-r border-border bg-muted/30 flex flex-col py-3 gap-0.5 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    "flex items-center gap-2.5 px-4 py-2 text-sm text-left transition-colors w-full rounded-none",
                    isActive
                      ? "bg-primary/10 text-primary font-medium border-r-2 border-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
                  <span className="leading-tight">{item.label}</span>
                  {isActive && <ChevronRight className="h-3.5 w-3.5 ml-auto text-primary" />}
                </button>
              )
            })}
          </nav>

          {/* Right content */}
          <ScrollArea className="flex-1">
            <div className="p-6 max-w-3xl">
              {ActiveSection && <ActiveSection />}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  )
}
