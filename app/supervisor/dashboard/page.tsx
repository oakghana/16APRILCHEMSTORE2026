import { SupervisorApprovalPanel } from "@/components/supervisor-approval-panel"
import { Metadata } from "next"

export const metadata: Metadata = {
  title: "Supervisor Dashboard - CHEMSTORE",
  description: "Review and approve chemical allocations and usage for research staff",
}

export default function SupervisorDashboardPage() {
  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto p-6">
        <SupervisorApprovalPanel />
      </div>
    </main>
  )
}
