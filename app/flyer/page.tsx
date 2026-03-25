"use client"

import { useRef } from "react"
import {
  Package,
  Truck,
  Warehouse,
  Send,
  BarChart3,
  Users,
  AlertTriangle,
  FileText,
  ChevronRight,
  Printer,
} from "lucide-react"

const workflowSteps = [
  {
    step: "01",
    title: "Procurement",
    description: "Supplier management and purchase orders initiated by Store Keepers",
    icon: Truck,
    color: "#1a5c2e",
  },
  {
    step: "02",
    title: "Chemical Receipt",
    description: "SIV numbers logged, batch tracked, expiry dates recorded on arrival",
    icon: Package,
    color: "#2d7a45",
  },
  {
    step: "03",
    title: "Stock Management",
    description: "Real-time inventory levels monitored across all regions and locations",
    icon: Warehouse,
    color: "#c8a84b",
  },
  {
    step: "04",
    title: "Issuance & Distribution",
    description: "Chemicals issued to departments via requisition with quantity tracking",
    icon: Send,
    color: "#1a5c2e",
  },
  {
    step: "05",
    title: "Usage Tracking",
    description: "Staff and Research Lab consumption logged with supervisor approval",
    icon: Users,
    color: "#2d7a45",
  },
  {
    step: "06",
    title: "Reporting & Analytics",
    description: "Ledger reports, audit trails, and KPI dashboards generated on demand",
    icon: BarChart3,
    color: "#c8a84b",
  },
]

const modules = [
  { name: "Stock Management", icon: Warehouse },
  { name: "Issuance Tracking", icon: Send },
  { name: "Expiration Monitoring", icon: AlertTriangle },
  { name: "Supplier Management", icon: Truck },
  { name: "Chemical Registry", icon: Package },
  { name: "Analytics Dashboard", icon: BarChart3 },
  { name: "Ledger Reports", icon: FileText },
  { name: "User Management", icon: Users },
]

const roles = [
  { title: "Admin", desc: "Full system access & configuration" },
  { title: "Head Office Central Stores Keeper", desc: "Global inventory oversight" },
  { title: "Regional Store Keeper", desc: "Regional inventory & issuances" },
  { title: "District Store Keeper", desc: "District-level stock management" },
  { title: "Staff (HO / Regional / District)", desc: "View assigned chemicals & stock" },
  { title: "Research Lab Staff", desc: "Log chemical usage & requests" },
  { title: "Research Supervisor", desc: "Approve lab usage & allocations" },
]

export default function FlyerPage() {
  const flyerRef = useRef<HTMLDivElement>(null)

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="min-h-screen bg-[#f5f0e8] font-sans">
      {/* Print button - hidden on print */}
      <div className="no-print fixed top-4 right-4 z-50">
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 bg-[#1a5c2e] text-white px-4 py-2 rounded-lg text-sm font-medium shadow-lg hover:bg-[#144a25] transition-colors"
        >
          <Printer className="w-4 h-4" />
          Print / Save as PDF
        </button>
      </div>

      {/* FLYER */}
      <div
        ref={flyerRef}
        className="max-w-4xl mx-auto bg-white shadow-2xl"
        style={{ minHeight: "297mm" }}
      >
        {/* HEADER */}
        <div className="bg-[#1a5c2e] px-10 pt-10 pb-8 relative overflow-hidden">
          {/* Decorative circles */}
          <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-white/5 -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-40 h-40 rounded-full bg-white/5 translate-y-1/2 -translate-x-1/2" />

          <div className="relative z-10 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-[#c8a84b] flex items-center justify-center">
                  <Package className="w-6 h-6 text-white" />
                </div>
                <div>
                  <p className="text-[#c8a84b] text-xs font-semibold tracking-widest uppercase">
                    Quality Control Company Ltd.
                  </p>
                  <h1 className="text-white text-2xl font-bold tracking-tight leading-tight">
                    QCC CHEMSTORE
                  </h1>
                </div>
              </div>
              <h2 className="text-white/90 text-4xl font-bold leading-tight text-balance max-w-lg">
                Chemical Inventory Management System
              </h2>
              <p className="text-white/60 mt-3 text-sm leading-relaxed max-w-md">
                A centralised digital platform for tracking, distributing, and reporting on all chemical assets across QCC regions, districts and research facilities.
              </p>
            </div>
            <div className="text-right hidden md:block">
              <p className="text-[#c8a84b] text-xs font-semibold tracking-widest uppercase mb-1">System Overview</p>
              <p className="text-white/40 text-xs">Version 2025</p>
            </div>
          </div>

          {/* Stats bar */}
          <div className="relative z-10 flex gap-6 mt-8 pt-6 border-t border-white/15">
            {[
              { value: "16", label: "System Modules" },
              { value: "7", label: "User Roles" },
              { value: "Real-time", label: "Stock Tracking" },
              { value: "Multi-tier", label: "Access Control" },
            ].map((stat) => (
              <div key={stat.label} className="flex-1">
                <p className="text-[#c8a84b] text-xl font-bold">{stat.value}</p>
                <p className="text-white/50 text-xs mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* WORKFLOW SECTION */}
        <div className="px-10 py-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-0.5 w-8 bg-[#1a5c2e]" />
            <h3 className="text-[#1a5c2e] text-xs font-bold tracking-widest uppercase">
              System Workflow
            </h3>
          </div>
          <h2 className="text-[#1a3d1f] text-2xl font-bold mb-2 text-balance">
            End-to-End Chemical Lifecycle
          </h2>
          <p className="text-[#5a7a62] text-sm mb-7 leading-relaxed">
            From supplier to storage to distribution — every step is tracked, verified and auditable.
          </p>

          {/* Flow steps */}
          <div className="grid grid-cols-3 gap-4 mb-2">
            {workflowSteps.map((step, idx) => {
              const Icon = step.icon
              return (
                <div key={step.step} className="relative">
                  <div
                    className="rounded-xl p-4 border border-[#e8e0d0]"
                    style={{ background: idx % 2 === 0 ? "#faf7f2" : "#f0f7f3" }}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-3xl font-black text-[#e8e0d0] leading-none">
                        {step.step}
                      </span>
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center"
                        style={{ background: step.color + "18" }}
                      >
                        <Icon className="w-4 h-4" style={{ color: step.color }} />
                      </div>
                    </div>
                    <h4 className="text-[#1a3d1f] font-bold text-sm mb-1">{step.title}</h4>
                    <p className="text-[#5a7a62] text-xs leading-relaxed">{step.description}</p>
                  </div>
                  {/* Connector arrow */}
                  {idx < workflowSteps.length - 1 && (idx + 1) % 3 !== 0 && (
                    <div className="absolute top-1/2 -right-2.5 -translate-y-1/2 z-10">
                      <ChevronRight className="w-4 h-4 text-[#c8a84b]" />
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Flow arrow bottom row */}
          <div className="flex justify-center mt-1 mb-6">
            <div className="flex items-center gap-2 text-xs text-[#5a7a62]">
              <div className="h-px w-16 bg-[#c8a84b]" />
              <span className="text-[#c8a84b] font-semibold tracking-wide">CONTINUOUS CYCLE</span>
              <div className="h-px w-16 bg-[#c8a84b]" />
            </div>
          </div>
        </div>

        {/* TWO COLUMN: MODULES + ROLES */}
        <div className="px-10 pb-8 grid grid-cols-2 gap-8">
          {/* Modules */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-0.5 w-8 bg-[#c8a84b]" />
              <h3 className="text-[#1a5c2e] text-xs font-bold tracking-widest uppercase">
                System Modules
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {modules.map((mod) => {
                const Icon = mod.icon
                return (
                  <div
                    key={mod.name}
                    className="flex items-center gap-2 bg-[#f5f0e8] rounded-lg px-3 py-2"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#1a5c2e] shrink-0" />
                    <span className="text-[#1a3d1f] text-xs font-medium leading-tight">{mod.name}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Roles */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-0.5 w-8 bg-[#c8a84b]" />
              <h3 className="text-[#1a5c2e] text-xs font-bold tracking-widest uppercase">
                User Roles
              </h3>
            </div>
            <div className="space-y-2">
              {roles.map((role, idx) => (
                <div key={role.title} className="flex items-start gap-2">
                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-white text-xs font-bold"
                    style={{ background: idx < 2 ? "#1a5c2e" : idx < 5 ? "#2d7a45" : "#c8a84b" }}
                  >
                    {idx + 1}
                  </div>
                  <div>
                    <p className="text-[#1a3d1f] text-xs font-semibold leading-tight">{role.title}</p>
                    <p className="text-[#5a7a62] text-xs leading-tight">{role.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* KEY FEATURES BANNER */}
        <div className="mx-10 mb-8 bg-[#f0f7f3] border border-[#c8d8cc] rounded-xl px-6 py-4">
          <p className="text-[#1a5c2e] text-xs font-bold tracking-widest uppercase mb-3">
            Key Capabilities
          </p>
          <div className="grid grid-cols-4 gap-4">
            {[
              { title: "Soft Delete", desc: "Deactivate and restore records — nothing is permanently lost" },
              { title: "Role-Based Access", desc: "Each user sees only what their role permits" },
              { title: "Expiry Alerts", desc: "Proactive monitoring of chemical expiration dates" },
              { title: "Audit Trail", desc: "Complete log of every action taken in the system" },
            ].map((feat) => (
              <div key={feat.title}>
                <p className="text-[#1a3d1f] font-bold text-xs mb-1">{feat.title}</p>
                <p className="text-[#5a7a62] text-xs leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* FOOTER */}
        <div className="bg-[#1a3d1f] px-10 py-5 flex items-center justify-between">
          <div>
            <p className="text-[#c8a84b] font-bold text-sm">QCC CHEMSTORE</p>
            <p className="text-white/40 text-xs mt-0.5">Quality Control Company Ltd. — Ghana</p>
          </div>
          <div className="text-right">
            <p className="text-white/50 text-xs">Internal Presentation — 2025</p>
            <p className="text-white/30 text-xs mt-0.5">Confidential</p>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; }
          .shadow-2xl { box-shadow: none !important; }
        }
        @page { size: A4; margin: 0; }
      `}</style>
    </div>
  )
}
