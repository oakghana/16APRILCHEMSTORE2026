"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { HelpCircle } from "lucide-react"
import { UserOnboardingWorkflow } from "@/components/user-onboarding-workflow"

interface OnboardingButtonProps {
  userRole?: string
  userLocation?: string
  locationRegion?: string
}

export function OnboardingButton({
  userRole = "Unknown",
  userLocation = "Central Store",
  locationRegion = "National",
}: OnboardingButtonProps) {
  const [showOnboarding, setShowOnboarding] = useState(false)

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setShowOnboarding(true)}
        title="Learn how to use the system based on your role"
        className="gap-2"
      >
        <HelpCircle className="h-4 w-4" />
        <span className="hidden sm:inline">How To</span>
      </Button>

      <UserOnboardingWorkflow
        open={showOnboarding}
        onOpenChange={setShowOnboarding}
        userRole={userRole}
        userLocation={userLocation}
        locationRegion={locationRegion}
      />
    </>
  )
}
