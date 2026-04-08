"use client"

import { useState, useEffect, useCallback, useMemo, memo } from "react"
import dynamic from "next/dynamic"
import { useDebounce } from "@/hooks/use-debounce"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Search, AlertTriangle, TrendingUp, Users, LogOut, Bell, Package, Mail, Moon, Sun, Globe, MapPin, CheckCircle2, ArrowRightLeft, Shield, HelpCircle, ClipboardCheck, Truck, ThumbsUp, BarChart3 } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { UserProfileDialog } from "@/components/user-profile-dialog"
import { ModuleLoadingFallback } from "@/components/module-loading-fallback"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { PermissionGuard } from "@/components/permission-guard"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { NotificationDropdown } from "@/components/notification-dropdown"
import { UserOnboardingWorkflow } from "@/components/user-onboarding-workflow"
import { AdminBatchApprovalTab } from "@/components/admin-batch-approval-tab"

// Lazy loaded modules using dynamic imports with loading fallback
const LoadingFallback = () => <ModuleLoadingFallback />

// Core dashboard modules
const ChemicalList = dynamic(() => import("@/components/chemical-list").then(mod => mod.ChemicalList), { loading: LoadingFallback, ssr: false })
const IssuanceTracking = dynamic(() => import("@/components/issuance-tracking").then(mod => ({ default: mod.IssuanceTracking })), { loading: LoadingFallback, ssr: false })
const ExpirationMonitoring = dynamic(() => import("@/components/expiration-monitoring").then(mod => ({ default: mod.ExpirationMonitoring })), { loading: LoadingFallback, ssr: false })
const ReportsAllocationsDashboard = dynamic(() => import("@/components/reports-allocations-dashboard").then(mod => ({ default: mod.ReportsAllocationsDashboard })), { loading: LoadingFallback, ssr: false })
const AnalyticsDashboard = dynamic(() => import("@/components/analytics-dashboard").then(mod => ({ default: mod.AnalyticsDashboard })), { loading: LoadingFallback, ssr: false })
const AdminModulesDashboard = dynamic(() => import("@/components/admin-modules-dashboard").then(mod => ({ default: mod.AdminModulesDashboard })), { loading: LoadingFallback, ssr: false })

// Issuance and confirmation modules
const IssuanceConfirmation = dynamic(() => import("@/components/issuance-confirmation").then(mod => ({ default: mod.IssuanceConfirmation })), { loading: LoadingFallback, ssr: false })

// Batch and Inspection modules
const InspectionTeamConfirmation = dynamic(() => import("@/components/inspection-team-confirmation").then(mod => ({ default: mod.InspectionTeamConfirmation })), { loading: LoadingFallback, ssr: false })
const BatchInspectionRequest = dynamic(() => import("@/components/batch-inspection-request").then(mod => ({ default: mod.BatchInspectionRequest })), { loading: LoadingFallback, ssr: false })

// Workflow modules
const ChemicalRequisitionForm = dynamic(() => import("@/components/chemical-requisition-form").then(mod => ({ default: mod.ChemicalRequisitionForm })), { loading: LoadingFallback, ssr: false })
const InterTransferWorkflow = dynamic(() => import("@/components/inter-transfer-workflow").then(mod => ({ default: mod.InterTransferWorkflow })), { loading: LoadingFallback, ssr: false })
const DigitalRequisitionWorkflow = dynamic(() => import("@/components/digital-requisition-workflow").then(mod => ({ default: mod.DigitalRequisitionWorkflow })), { loading: LoadingFallback, ssr: false })
const RequisitionsManagement = dynamic(() => import("@/components/requisitions-management").then(mod => ({ default: mod.RequisitionsManagement })), { loading: LoadingFallback, ssr: false })

// Approval modules
const HOExecutiveApprovals = dynamic(() => import("@/components/ho-executive-approvals").then(mod => ({ default: mod.HOExecutiveApprovals })), { loading: LoadingFallback, ssr: false })
const HODApprovals = dynamic(() => import("@/components/hod-approvals").then(mod => ({ default: mod.HODApprovals })), { loading: LoadingFallback, ssr: false })

// Transfer modules
const RegionalStockTransfer = dynamic(() => import("@/components/regional-stock-transfer").then(mod => ({ default: mod.RegionalStockTransfer })), { loading: LoadingFallback, ssr: false })
const RestockTransferConfirmation = dynamic(() => import("@/components/restock-transfer-confirmation").then(mod => ({ default: mod.RestockTransferConfirmation })), { loading: LoadingFallback, ssr: false })

interface DashboardStats {
  totalChemicals: number
  lowStockItems: number
  expiringItems: number
  totalLocations: number
  lowStockDetails?: Array<{
    name: string
    location: string
    current_stock: number
    minimum_level: number
    unit?: string
  }>
  expiringDetails?: Array<{
    name: string
    expiry_date: string
    location: string
    quantity: number
    unit?: string
    batch_number?: string
    days_remaining?: number
  }>
  locationDetails?: Array<{
    name: string
    type: string
    region: string
    chemical_count: number
  }>
}

export function ChemicalDashboard({ onShowWorkflowGuide }: { onShowWorkflowGuide?: () => void }) {
  const router = useRouter()
  const { user, logout, hasPermission, isRole, isAdmin, isCentralKeeper, isRegionalKeeper, isDistrictKeeper } = useAuth()
  const isKeeper = isDistrictKeeper || isRegionalKeeper || isCentralKeeper
  const isStaff = isRole("Head Office Staff") || isRole("Regional Staff") || isRole("District Staff")
  const [stats, setStats] = useState<DashboardStats>({
    totalChemicals: 0,
    lowStockItems: 0,
    expiringItems: 0,
    totalLocations: 0,
  })
  const [searchTerm, setSearchTerm] = useState("")
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [showProfileDialog, setShowProfileDialog] = useState(false)
  const [theme, setTheme] = useState<"light" | "dark">("light")
  const [activeTab, setActiveTab] = useState<string>("")
  const [preselectedRequisitionId, setPreselectedRequisitionId] = useState<number | undefined>(undefined)
  const [prePopulateIssuanceRequisition, setPrePopulateIssuanceRequisition] = useState<any>(null)
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null)
  const [metricsDialogOpen, setMetricsDialogOpen] = useState(false)
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false)

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme")
    if (savedTheme === "dark" || savedTheme === "light") {
      setTheme(savedTheme)
    }
  }, [])

  useEffect(() => {
    const html = document.documentElement
    if (theme === "dark") {
      html.classList.add("dark")
    } else {
      html.classList.remove("dark")
    }
    localStorage.setItem("theme", theme)
  }, [theme])

  const isKeeperRole = user?.user_roles?.name === "District Store Keeper" ||
    user?.user_roles?.name === "Regional Store Keeper" ||
    user?.user_roles?.name === "Head Office Central Stores Keeper"

  const isRegionalOrDistrictStoreUser = user?.user_roles?.name === "Regional Store Keeper" ||
    user?.user_roles?.name === "District Store Keeper" ||
    user?.user_roles?.name === "Regional Staff" ||
    user?.user_roles?.name === "District Staff"

  const isHeadOfficeExecutive = user?.user_roles?.name === "Head Office Executive"
  
  const isHeadOfDepartment = user?.user_roles?.name === "Head Office Head of Department"

  // Filter users by location/region for dropdowns
  const getFilteredUsersForDropdown = useCallback((allUsers: any[]) => {
    if (isHeadOfficeExecutive) {
      return allUsers
    }

    if (isRegionalOrDistrictStoreUser || isKeeperRole) {
      const userRegionId = user?.qcc_regions?.id
      const userLocationId = user?.location_id
      
      return allUsers.filter((u: any) => {
        if (u.location_id === userLocationId) return true
        if (u.qcc_regions?.id === userRegionId) return true
        if (u.user_roles?.name === "Head Office Executive") return true
        return false
      })
    }

    return allUsers
  }, [user, isHeadOfficeExecutive, isRegionalOrDistrictStoreUser, isKeeperRole])

  const isHOCentralKeeper = user?.user_roles?.name === "Head Office Central Stores Keeper"
  const isResearchStaff = user?.user_roles?.name?.toLowerCase().includes("research") || false
  const isHeadOfficeStorekeeper = user?.user_roles?.name === "Head Office Central Stores Keeper" || user?.user_roles?.name === "HO Storekeeper"
  const isHeadOfficeAccountHead = user?.user_roles?.name === "Head Office Account Head"
  const isHOHeadOfDepartment = user?.user_roles?.name?.toLowerCase().includes("head of department") || user?.user_roles?.name?.toLowerCase().includes("hod")
  const canSeeExpirationTab = isAdmin || isHeadOfficeExecutive || isHOCentralKeeper
  const canAccessBatchInspection = Boolean(
    user?.user_roles?.name?.includes("Inspection") || isResearchStaff || isAdmin || isHeadOfficeExecutive || isHOCentralKeeper
  )
  const canAccessAdminModules = isAdmin

  const visibleTabs = useMemo(() => {
    if (isAdmin) {
      return ["reports", "admin"]
    }

    const tabs: string[] = ["issuance", "confirmations", "transfers"]
    if (canSeeExpirationTab) tabs.push("expiration")
    tabs.push("batch-inspection", "requisitions", "reports")
    return tabs
  }, [isAdmin, canSeeExpirationTab])

  useEffect(() => {
    if (!activeTab || !visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0] || "issuance")
    }
  }, [activeTab, visibleTabs])

  const mobilePrimaryTabs = useMemo(() => {
    const base = ["issuance", "confirmations", "transfers", "reports"]
    if (canAccessAdminModules) base.push("admin")
    return base.filter((tab) => visibleTabs.includes(tab))
  }, [visibleTabs, canAccessAdminModules])

  const tabLabelMap: Record<string, string> = {
    issuance: "Issuance",
    confirmations: "Confirmations",
    transfers: "Transfers",
    expiration: "Expiration",
    "batch-inspection": "Batch Inspection",
    requisitions: "Requisitions",
    reports: "Reports & Allocations",
    admin: "Admin",
  }

  // Fetch dashboard stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const supabase = await createClient()

        const today = new Date()
        const in30Days = new Date(today)
        in30Days.setDate(today.getDate() + 30)
        const todayStr = today.toISOString().split("T")[0]
        const in30DaysStr = in30Days.toISOString().split("T")[0]

        // Active inventory: unique chemicals that currently have stock > 0.
        const [
          { data: activeStockRows, error: activeStockError },
          { data: lowStockRows, error: lowStockError },
          { count: expiringCount, error: expiringError },
          { count: locationCount, error: locationError },
        ] = await Promise.all([
          supabase
            .from("chemical_stock")
            .select("chemical_id,current_stock")
            .gt("current_stock", 0),
          supabase
            .from("chemical_stock")
            .select("id,current_stock,minimum_stock"),
          supabase
            .from("chemical_receipts")
            .select("id", { count: "exact", head: true })
            .eq("is_deactivated", false)
            .gte("expiry_date", todayStr)
            .lte("expiry_date", in30DaysStr),
          supabase
            .from("qcc_locations")
            .select("id", { count: "exact", head: true })
            .eq("active", true),
        ])

        if (activeStockError) throw activeStockError
        if (lowStockError) throw lowStockError
        if (expiringError) throw expiringError
        if (locationError) throw locationError

        const uniqueActiveChemicalCount = new Set((activeStockRows || []).map((r: any) => r.chemical_id).filter(Boolean)).size
        const lowStockCount = (lowStockRows || []).filter((r: any) => {
          const currentStock = Number(r.current_stock || 0)
          const minimumStock = Number(r.minimum_stock || 0)
          return currentStock <= minimumStock
        }).length

        setStats({
          totalChemicals: uniqueActiveChemicalCount,
          lowStockItems: lowStockCount || 0,
          expiringItems: expiringCount || 0,
          totalLocations: locationCount || 0,
        })
      } catch (error) {
        console.error("[v0] Error fetching dashboard stats:", error)
      }
    }

    fetchStats()
  }, [])

  const renderRoleContent = () => {
    if (!user) return null

    const roleName = user?.user_roles?.name

    return (
      <>
        {/* Issuance Tab */}
        <TabsContent value="issuance" className="space-y-4">
          {isKeeper ? (
            <IssuanceTracking
              prePopulateRequisition={prePopulateIssuanceRequisition}
              onPrePopulateConsumed={() => setPrePopulateIssuanceRequisition(null)}
            />
          ) : isStaff ? (
            <IssuanceConfirmation />
          ) : (
            <div className="text-center p-8 text-gray-500">
              You don&apos;t have access to this section
            </div>
          )}
        </TabsContent>

        {/* Confirmations Tab */}
        <TabsContent value="confirmations" className="space-y-4">
          {roleName?.includes("Inspection") ? (
            <InspectionTeamConfirmation />
          ) : (
            <IssuanceConfirmation />
          )}
        </TabsContent>

        {/* Transfers Tab */}
        <TabsContent value="transfers" className="space-y-4">
          {isHeadOfficeExecutive ? (
            <InterTransferWorkflow />
          ) : isKeeperRole ? (
            <RegionalStockTransfer />
          ) : (
            <RestockTransferConfirmation />
          )}
        </TabsContent>

        {/* Expiration Tab */}
        {canSeeExpirationTab && (
          <TabsContent value="expiration" className="space-y-4">
            <ExpirationMonitoring />
          </TabsContent>
        )}

        {/* Batch Inspection Tab */}
        <TabsContent value="batch-inspection" className="space-y-4">
          {canAccessBatchInspection ? (
            <BatchInspectionRequest />
          ) : (
            <InspectionTeamConfirmation />
          )}
        </TabsContent>

        {/* Requisitions Tab */}
        <TabsContent value="requisitions" className="space-y-4">
          {isStaff ? (
            <ChemicalRequisitionForm />
          ) : isHeadOfDepartment ? (
            <RequisitionsManagement />
          ) : (
            <DigitalRequisitionWorkflow />
          )}
        </TabsContent>

        {/* Reports & Allocations Tab */}
        <TabsContent value="reports" className="space-y-4">
          <ReportsAllocationsDashboard
            userId={user?.id ? String(user.id) : undefined}
            userRole={user?.user_roles?.name}
            locationId={user?.location_id ? String(user.location_id) : undefined}
          />
        </TabsContent>

        {/* Admin Tab */}
        {canAccessAdminModules && (
          <TabsContent value="admin" className="space-y-4">
            <AdminModulesDashboard />
          </TabsContent>
        )}
      </>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-white">
        <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-center sm:justify-between p-3 sm:p-4 max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.png"
              alt="QCC"
              width={40}
              height={40}
              className="rounded"
            />
            <h1 className="text-lg sm:text-2xl font-bold">QCC CHEMSTORE</h1>
          </div>
          
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-4 w-full sm:w-auto">
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-80"
            />
            <NotificationDropdown userId={user?.id} />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </Button>
            <Button variant="ghost" size="icon">
              <Globe className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowProfileDialog(true)}
            >
              <Avatar className="h-8 w-8">
                <AvatarFallback>
                  {user?.first_name?.charAt(0)}{user?.last_name?.charAt(0)}
                </AvatarFallback>
              </Avatar>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={async () => {
                await logout()
                router.push("/auth/login")
              }}
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="max-w-7xl mx-auto p-3 sm:p-4 pb-24 sm:pb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active in inventory</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalChemicals}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Below minimum</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{stats.lowStockItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">In 30 days</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{stats.expiringItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active storage</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalLocations}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs value={activeTab || "issuance"} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="w-full h-auto p-1 bg-white border flex gap-1 overflow-x-auto whitespace-nowrap justify-start">
            {visibleTabs.map((tab) => (
              <TabsTrigger key={tab} value={tab} className="shrink-0">
                {tabLabelMap[tab] || tab}
              </TabsTrigger>
            ))}
          </TabsList>

          {renderRoleContent()}
        </Tabs>
      </div>

      {/* Mobile Bottom Navigation */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className={`grid gap-1 px-2 py-2 ${mobilePrimaryTabs.length <= 2 ? "grid-cols-2" : mobilePrimaryTabs.length <= 4 ? "grid-cols-4" : "grid-cols-5"}`}>
          {mobilePrimaryTabs.map((tab) => {
            const isActive = (activeTab || "issuance") === tab
            const label =
              tab === "issuance"
                ? "Issue"
                : tab === "confirmations"
                  ? "Confirm"
                  : tab === "transfers"
                    ? "Transfer"
                    : tab === "reports"
                      ? "Reports"
                      : "Admin"

            return (
              <Button
                key={tab}
                type="button"
                variant={isActive ? "default" : "ghost"}
                size="sm"
                className="h-12 flex flex-col items-center justify-center gap-0.5 text-[11px]"
                onClick={() => setActiveTab(tab)}
              >
                {tab === "issuance" && <Package className="h-4 w-4" />}
                {tab === "confirmations" && <CheckCircle2 className="h-4 w-4" />}
                {tab === "transfers" && <ArrowRightLeft className="h-4 w-4" />}
                {tab === "reports" && <BarChart3 className="h-4 w-4" />}
                {tab === "admin" && <Shield className="h-4 w-4" />}
                <span>{label}</span>
              </Button>
            )
          })}
        </div>
      </div>

      {/* Dialogs */}
      <UserProfileDialog
        open={showProfileDialog}
        onOpenChange={setShowProfileDialog}
        user={user}
      />

      <AddChemicalDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
      />
    </div>
  )
}
