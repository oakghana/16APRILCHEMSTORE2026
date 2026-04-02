import { ResearchStaffDashboardAdvanced } from '@/components/research-staff-dashboard-advanced'

export const metadata = {
  title: 'Research Department Dashboard | CHEMSTORE',
  description: 'Chemical Batch Inspection & Scientific Rate Documentation',
}

export default function ResearchDashboardPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50 p-8">
      <div className="max-w-7xl mx-auto">
        <ResearchStaffDashboardAdvanced />
      </div>
    </div>
  )
}
