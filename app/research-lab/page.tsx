import { ResearchLabDashboard } from "@/components/research-lab-dashboard"
import { Metadata } from "next"

export const metadata: Metadata = {
  title: "Research Lab Dashboard - CHEMSTORE",
  description: "Track and manage your allocated chemicals for laboratory tasks",
}

export default function ResearchLabPage() {
  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto p-6">
        <ResearchLabDashboard />
      </div>
    </main>
  )
}
