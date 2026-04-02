import { ResearchStaffDashboard } from '@/components/research-staff-dashboard'
import { useAuth } from '@/lib/auth'

export const metadata = {
  title: 'Research Department Dashboard | CHEMSTORE',
  description: 'Chemical Formulation Input, Requisition & Report Generation',
}

export default function ResearchDashboardPage() {
  // Note: In server component, you would get user from auth context
  // For now, we'll render the dashboard expecting user prop from parent
  const mockUser = {
    id: 1,
    full_name: 'Research Staff',
    email: 'research@chemstore.com',
    user_roles: { name: 'Research Staff' }
  }

  return (
    <div className="min-h-screen bg-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <ResearchStaffDashboard user={mockUser} />
      </div>
    </div>
  )
}
