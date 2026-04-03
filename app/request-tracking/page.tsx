import { RequestTrackingDashboard } from '@/components/request-tracking-dashboard'
import { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Request Tracking | QCC CHEMSTORE',
  description: 'Track the status of your chemical requisitions and restock requests through the approval workflow',
}

export default function RequestTrackingPage() {
  return (
    <main className="container py-8 space-y-6 pb-20">
      <RequestTrackingDashboard />
    </main>
  )
}
