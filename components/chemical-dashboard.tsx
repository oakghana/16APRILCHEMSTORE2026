"use client"

// Build cache buster: inter-transfer-workflow-20260331-v1
import { useState, useEffect, useCallback, useMemo, memo } from "react"
import dynamic from "next/dynamic"
import { useDebounce } from "@/hooks/use-debounce"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Search, AlertTriangle, TrendingUp, Users, LogOut, Bell, Package, Mail, Moon, Sun, Globe, MapPin, CheckCircle2, ArrowRightLeft, Shield, HelpCircle, ClipboardCheck, Truck, ThumbsUp } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { UserProfileDialog } from "@/components/user-profile-dialog"
import { ModuleLoadingFallback } from "@/components/module-loading-fallback"

// Lazy loaded modules using dynamic imports with loading fallback
const LoadingFallback = () => <ModuleLoadingFallback />
const ChemicalList = dynamic(() => import("@/components/chemical-list").then(mod => mod.ChemicalList), { loading: LoadingFallback, ssr: false })
const IssuanceTracking = dynamic(() => import("@/components/issuance-tracking").then(mod => ({ default: mod.IssuanceTracking })), { loading: LoadingFallback, ssr: false })
const ExpirationMonitoring = dynamic(() => import("@/components/expiration-monitoring").then(mod => ({ default: mod.ExpirationMonitoring })), { loading: LoadingFallback, ssr: false })
const AnalyticsDashboard = dynamic(() => import("@/components/analytics-dashboard").then(mod => ({ default: mod.AnalyticsDashboard })), { loading: LoadingFallback, ssr: false })
const LedgerReport = dynamic(() => import("@/components/ledger-report").then(mod => ({ default: mod.LedgerReport })), { loading: LoadingFallback, ssr: false })
const InventoryModule = dynamic(() => import("@/components/inventory-module").then(mod => ({ default: mod.InventoryModule })), { loading: LoadingFallback, ssr: false })
const SupplierManagement = dynamic(() => import("@/components/supplier-management").then(mod => ({ default: mod.SupplierManagement })), { loading: LoadingFallback, ssr: false })
const ChemicalUsageTracker = dynamic(() => import("@/components/chemical-usage-tracker").then(mod => ({ default: mod.ChemicalUsageTracker })), { loading: LoadingFallback, ssr: false })
const CustomReports = dynamic(() => import("@/components/custom-reports").then(mod => ({ default: mod.CustomReports })), { loading: LoadingFallback, ssr: false })
const KeeperUsageDashboard = dynamic(() => import("@/components/keeper-usage-dashboard"), { loading: LoadingFallback, ssr: false })
const TransactionsTable = dynamic(() => import("@/components/transactions-table").then(mod => ({ default: mod.TransactionsTable })), { loading: LoadingFallback, ssr: false })
const StaffStockDashboard = dynamic(() => import("@/components/staff-stock-dashboard").then(mod => ({ default: mod.StaffStockDashboard })), { loading: LoadingFallback, ssr: false })
const UserManagement = dynamic(() => import("@/components/user-management").then(mod => ({ default: mod.UserManagement })), { loading: LoadingFallback, ssr: false })
const DatabaseBackup = dynamic(() => import("@/components/database-backup").then(mod => ({ default: mod.DatabaseBackup })), { loading: LoadingFallback, ssr: false })
const RoleManagement = dynamic(() => import("@/components/role-management").then(mod => ({ default: mod.RoleManagement })), { loading: LoadingFallback, ssr: false })
const MonitoringDashboard = dynamic(() => import("@/components/monitoring-dashboard").then(mod => ({ default: mod.MonitoringDashboard })), { loading: LoadingFallback, ssr: false })
const LocationManagement = dynamic(() => import("@/components/location-management").then(mod => ({ default: mod.LocationManagement })), { loading: LoadingFallback, ssr: false })
const RegionManagement = dynamic(() => import("@/components/region-management").then(mod => ({ default: mod.RegionManagement })), { loading: LoadingFallback, ssr: false })
const ZoneManagement = dynamic(() => import("@/components/zone-management").then(mod => ({ default: mod.ZoneManagement })), { loading: LoadingFallback, ssr: false })
const TallyCardSystem = dynamic(() => import("@/components/tally-card-system").then(mod => ({ default: mod.TallyCardSystem })), { loading: LoadingFallback, ssr: false })
const StockTab = dynamic(() => import("@/components/stock-tab").then(mod => ({ default: mod.StockTab })), { loading: LoadingFallback, ssr: false })
const IssuanceConfirmation = dynamic(() => import("@/components/issuance-confirmation").then(mod => ({ default: mod.IssuanceConfirmation })), { loading: LoadingFallback, ssr: false })
const InterTransferWorkflow = dynamic(() => import("@/components/inter-transfer-workflow").then(mod => ({ default: mod.InterTransferWorkflow })), { loading: LoadingFallback, ssr: false })
const HOExecutiveApprovals = dynamic(() => import("@/components/ho-executive-approvals").then(mod => ({ default: mod.HOExecutiveApprovals })), { loading: LoadingFallback, ssr: false })
const DigitalRequisitionWorkflow = dynamic(() => import("@/components/digital-requisition-workflow").then(mod => ({ default: mod.DigitalRequisitionWorkflow })), { loading: LoadingFallback, ssr: false })
const InspectionTeamConfirmation = dynamic(() => import("@/components/inspection-team-confirmation").then(mod => ({ default: mod.InspectionTeamConfirmation })), { loading: LoadingFallback, ssr: false })
const BatchInspectionRequest = dynamic(() => import("@/components/batch-inspection-request").then(mod => ({ default: mod.BatchInspectionRequest })), { loading: LoadingFallback, ssr: false })
const RegionalStockTransfer = dynamic(() => import("@/components/regional-stock-transfer").then(mod => ({ default: mod.RegionalStockTransfer })), { loading: LoadingFallback, ssr: false })
const RestockTransferConfirmation = dynamic(() => import("@/components/restock-transfer-confirmation").then(mod => ({ default: mod.RestockTransferConfirmation })), { loading: LoadingFallback, ssr: false })
const RequisitionsManagement = dynamic(() => import("@/components/requisitions-management").then(mod => ({ default: mod.RequisitionsManagement })), { loading: LoadingFallback, ssr: false })
const ChemicalRequisitionForm = dynamic(() => import("@/components/chemical-requisition-form").then(mod => ({ default: mod.ChemicalRequisitionForm })), { loading: LoadingFallback, ssr: false })
const HODApprovals = dynamic(() => import("@/components/hod-approvals").then(mod => ({ default: mod.HODApprovals })), { loading: LoadingFallback, ssr: false })
const InventoryManagementCombined = dynamic(() => import("@/components/inventory-management-combined").then(mod => ({ default: mod.InventoryManagementCombined })), { loading: LoadingFallback, ssr: false })
const ModernStaffUsageDashboard = dynamic(() => import("@/components/modern-staff-usage-dashboard").then(mod => ({ default: mod.ModernStaffUsageDashboard })), { loading: LoadingFallback, ssr: false })
const DepartmentManagement = dynamic(() => import("@/components/department-management").then(mod => ({ default: mod.DepartmentManagement })), { loading: LoadingFallback, ssr: false })
const AuditTrailViewer = dynamic(() => import("@/components/audit-trail-viewer").then(mod => ({ default: mod.AuditTrailViewer })), { loading: LoadingFallback, ssr: false })
const ModernNotificationSystem = dynamic(() => import("@/components/modern-notification-system").then(mod => ({ default: mod.ModernNotificationSystem })), { loading: LoadingFallback, ssr: false })
const StockTransfer = dynamic(() => import("@/components/stock-transfer").then(mod => ({ default: mod.StockTransfer })), { loading: LoadingFallback, ssr: false })
const StockRestockRequest = dynamic(() => import("@/components/stock-restock-request").then(mod => ({ default: mod.StockRestockRequest })), { loading: LoadingFallback, ssr: false })
const CombinedAnalyticsDashboard = dynamic(() => import("@/components/combined-analytics-dashboard").then(mod => ({ default: mod.CombinedAnalyticsDashboard })), { loading: LoadingFallback, ssr: false })
const StaffIncomingIssuances = dynamic(() => import("@/components/staff-incoming-issuances").then(mod => ({ default: mod.StaffIncomingIssuances })), { loading: LoadingFallback, ssr: false })

import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { PermissionGuard } from "@/components/permission-guard"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { NotificationDropdown } from "@/components/notification-dropdown"
import { UserOnboardingWorkflow } from "@/components/user-onboarding-workflow"
import { AdminBatchApprovalTab } from "@/components/admin-batch-approval-tab"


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
    // HO Executive can see all users nationwide
    if (isHeadOfficeExecutive) {
      return allUsers
    }

    // Regional/District keepers and staff see only users in their location/region
    if (isRegionalOrDistrictStoreUser || isKeeperRole) {
      const userRegionId = user?.qcc_regions?.id
      const userLocationId = user?.location_id
      
      return allUsers.filter((u: any) => {
        // Include users from same location
        if (u.location_id === userLocationId) return true
        // Include users from same region
        if (u.qcc_regions?.id === userRegionId) return true
        // Include HO Executive (for approvals)
        if (u.user_roles?.name === "Head Office Executive") return true
        return false
      })
    }

    // Default: return all users
    return allUsers
  }, [user, isHeadOfficeExecutive, isRegionalOrDistrictStoreUser, isKeeperRole])

  const isHOCentralKeeper = user?.user_roles?.name === "Head Office Central Stores Keeper"

  const isHeadOfficeStorekeeper = user?.user_roles?.name === "Head Office Central Stores Keeper" || user?.user_roles?.name === "HO Storekeeper"

  const isHeadOfficeAccountHead = user?.user_roles?.name === "Head Office Account Head"

  const isHOHeadOfDepartment = user?.user_roles?.name?.toLowerCase().includes("head of department") || user?.user_roles?.name?.toLowerCase().includes("hod")

  const canSeeExpirationTab = isAdmin || isHeadOfficeExecutive || isHOCentralKeeper

  const isRegionalManager = user?.user_roles?.name?.toLowerCase().includes("regional manager")

  const isSecurityOfficer = user?.user_roles?.name?.toLowerCase().includes("security officer")

  const isDistrictOfficer = user?.user_roles?.name?.toLowerCase().includes("district officer")

  const isZonalOfficer = user?.user_roles?.name?.toLowerCase().includes("zonal")

  const isResearchStaff = user?.user_roles?.name === "Research Staff" ||
    user?.user_roles?.name === "Research" ||
    user?.user_roles?.name === "QA Research" ||
    user?.user_roles?.name === "Research Officer"

  const canSeeTransfersTab = user?.user_roles?.name === "Regional Store Keeper" ||
    user?.user_roles?.name === "District Store Keeper" ||
    isHeadOfficeExecutive ||
    isHOCentralKeeper ||
    isHeadOfficeAccountHead ||
    isRegionalManager ||
    isDistrictOfficer ||
    isZonalOfficer

  const canSeeInventoryTab = isHeadOfficeExecutive || isHeadOfficeAccountHead

  const canSeeApprovalTab = isRegionalManager || isHOHeadOfDepartment || isHeadOfficeExecutive || isHeadOfficeAccountHead || isDistrictOfficer || isSecurityOfficer || isZonalOfficer

  const shouldRemoveInventoryFromKeepers = user?.user_roles?.name === "Regional Store Keeper" ||
    user?.user_roles?.name === "District Store Keeper" ||
    user?.user_roles?.name === "Head Office Central Stores Keeper" ||
    user?.user_roles?.name === "Regional Manager"

  // Inspection team: the roles that must confirm batch inspections
  // Note: Security Officer is NOT part of the inspection team - they have read-only audit access
  const isInspectionTeamMember = user?.user_roles?.name === "Audit" ||
    user?.user_roles?.name === "Audit Inspector" ||
    user?.user_roles?.name === "Procurement" ||
    user?.user_roles?.name === "Procurement Inspector" ||
    user?.user_roles?.name === "Security" ||
    user?.user_roles?.name === "Security Inspector" ||
    user?.user_roles?.name === "Security Manager" ||
    user?.user_roles?.name === "Security Role" ||
    user?.user_roles?.name === "User Department" ||
    user?.user_roles?.name === "User Department Inspector" ||
    isResearchStaff

  useEffect(() => {
    loadDashboardStats()
    // Load theme from localStorage
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null
    if (savedTheme) {
      setTheme(savedTheme)
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const newTheme = prev === "light" ? "dark" : "light"
      localStorage.setItem("theme", newTheme)
      const html = document.documentElement
      if (newTheme === "dark") {
        html.classList.add("dark")
      } else {
        html.classList.remove("dark")
      }
      return newTheme
    })
  }, [])

  const loadDashboardStats = useCallback(async () => {
    try {
      const supabase = createClient()
      const isCentralKeeper = user?.user_roles?.name === "Head Office Central Stores Keeper"
      const isLocationRestricted = !isCentralKeeper && isKeeperRole

      // Count unique chemicals from chemical_receipts table (actual receipts in system)
      let chemicalQuery = supabase
        .from("chemical_receipts")
        .select("chemical_id", { count: "exact", head: true })
      
      if (isLocationRestricted && user?.location_id) {
        chemicalQuery = chemicalQuery.eq("location_id", user.location_id)
      }
      
      const chemicalResult = await chemicalQuery
      const { count: chemicalCount } = chemicalResult

      // Low stock — count + details
      let stockDetailQuery = supabase
        .from("chemical_stock")
        .select(`
          current_stock,
          minimum_stock,
          location_id,
          chemicals!chemical_stock_chemical_id_fkey(name, measurement_unit),
          qcc_locations!chemical_stock_location_id_fkey(name)
        `)
        .lt("current_stock", "minimum_stock")
      if (isLocationRestricted && user?.location_id) {
        stockDetailQuery = stockDetailQuery.eq("location_id", user.location_id)
      }
      const { data: stockDetailData } = await stockDetailQuery
      const lowStockCount = stockDetailData?.length || 0
      const lowStockDetails = (stockDetailData || []).map((s: any) => ({
        name: s.chemicals?.name || 'Unknown',
        location: s.qcc_locations?.name || `Location ${s.location_id}`,
        current_stock: s.current_stock,
        minimum_level: s.minimum_stock,
        unit: s.chemicals?.measurement_unit || '',
      }))

      const thirtyDaysFromNow = new Date()
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30)

      // Expiring — count + details with chemical names and location names
      let expiringDetailQuery = supabase
        .from("chemical_receipts")
        .select(`
          expiry_date,
          number_of_units,
          unit_type,
          location_id,
          batch_number,
          chemicals!chemical_receipts_chemical_id_fkey(name, measurement_unit),
          qcc_locations!chemical_receipts_location_id_fkey(name)
        `)
        .lte("expiry_date", thirtyDaysFromNow.toISOString().split("T")[0])
        .order("expiry_date", { ascending: true })
      if (isLocationRestricted && user?.location_id) {
        expiringDetailQuery = expiringDetailQuery.eq("location_id", user.location_id)
      }
      const { data: expiringDetailData } = await expiringDetailQuery
      const expiringCount = expiringDetailData?.length || 0
      const expiringDetails = (expiringDetailData || []).map((r: any) => ({
        name: r.chemicals?.name || 'Unknown',
        expiry_date: r.expiry_date,
        location: r.qcc_locations?.name || `Location ${r.location_id}`,
        quantity: r.number_of_units,
        unit: r.unit_type || r.chemicals?.measurement_unit || '',
        batch_number: r.batch_number || 'N/A',
        days_remaining: Math.ceil((new Date(r.expiry_date).getTime() - Date.now()) / 86400000),
      }))

      // Locations — count + details
      let locationDetailQuery = supabase
        .from("qcc_locations")
        .select(`
          id,
          name,
          type,
          qcc_regions!qcc_locations_region_id_fkey(name)
        `)
        .eq("active", true)
      if (isLocationRestricted && user?.location_id) {
        locationDetailQuery = locationDetailQuery.eq("id", user.location_id)
      }
      const { data: locationDetailData } = await locationDetailQuery
      const locationCount = locationDetailData?.length || 0

      // For each location, count chemicals stored
      const locationDetails = await Promise.all(
        (locationDetailData || []).slice(0, 10).map(async (loc: any) => {
          const { count: chemCount } = await supabase
            .from("chemical_receipts")
            .select("id", { count: "exact", head: true })
            .eq("location_id", loc.id)
          return {
            name: loc.name,
            type: loc.type || 'Store',
            region: loc.qcc_regions?.name || 'N/A',
            chemical_count: chemCount || 0,
          }
        })
      )

      setStats({
        totalChemicals: chemicalCount || 0,
        lowStockItems: lowStockCount,
        expiringItems: expiringCount,
        totalLocations: locationCount,
        lowStockDetails,
        expiringDetails,
        locationDetails,
      })
    } catch (error) {
      console.error("Error loading dashboard stats:", error)
    }
    }, [user, isKeeperRole])

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="bg-card/95 backdrop-blur-sm border-b border-border px-3 py-2 md:px-6 md:py-3 sticky top-0 z-40 shadow-sm">
        <div className="flex items-center justify-between gap-2 md:gap-4">
          {/* Logo */}
          <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
            <Image 
              src="/logo.png" 
              alt="QCC Logo" 
              width={36} 
              height={36} 
              className="w-8 h-8 md:w-9 md:h-9 rounded-full object-contain"
            />
            <h1 className="text-sm md:text-base font-bold text-foreground font-serif truncate">QCC CHEMSTORE</h1>
          </div>

          {/* Search bar - responsive */}
          <div className="flex-1 max-w-xs md:max-w-md">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchTerm}
                onChange={useCallback((e) => setSearchTerm(e.target.value), [])}
                className="pl-7 pr-3 py-1.5 md:py-2 text-xs md:text-sm bg-background/50 border-border h-8 md:h-9 focus:bg-background transition-colors"
              />
            </div>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1 md:gap-2 flex-shrink-0">
            {onShowWorkflowGuide && isAdmin && (
              <Button
                size="icon"
                variant="ghost"
                onClick={onShowWorkflowGuide}
                title="Workflow Guide (Admin)"
                className="h-7 w-7 md:h-8 md:w-8"
              >
                <HelpCircle className="h-4 w-4" />
              </Button>
            )}
            <Button 
              size="icon" 
              variant="ghost" 
              onClick={() => router.push("/messages")}
              title="Messages"
              className="h-7 w-7 md:h-8 md:w-8"
            >
              <Mail className="h-4 w-4" />
            </Button>
            <NotificationDropdown 
              userId={user?.id}
              onShowOnboarding={() => setShowOnboardingGuide(true)}
            />
            <Button 
              size="icon" 
              variant="ghost" 
              onClick={toggleTheme}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="h-7 w-7 md:h-8 md:w-8"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>
            <Button size="icon" variant="ghost" onClick={logout} title="Logout" className="h-7 w-7 md:h-8 md:w-8">
              <LogOut className="h-4 w-4" />
            </Button>
            {user && (
              <button
                onClick={() => setShowProfileDialog(true)}
                className="flex items-center gap-2 pl-1.5 pr-2 border-l border-border hover:opacity-80 transition-opacity cursor-pointer"
                title="View profile"
              >
                <Avatar className="h-6 w-6 md:h-7 md:w-7">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium text-[10px]">
                    {user.full_name
                      ?.split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
                {user.user_roles?.name && (
                  <Badge variant="outline" className="text-xs hidden sm:flex">
                    {user.user_roles.name}
                  </Badge>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 p-3 md:p-6 space-y-4 md:space-y-6">
        {/* Stats Grid - Optimized for mobile - Now Clickable */}
        <div className="grid gap-3 md:gap-4 grid-cols-2 lg:grid-cols-4">
          {/* Total Chemicals Card */}
          <Card 
            className="shadow-sm hover:shadow-lg transition-all duration-200 border-border bg-card cursor-pointer hover:scale-105 transform"
            onClick={() => { setSelectedMetric('chemicals'); setMetricsDialogOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 md:pb-3">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground line-clamp-1">Total Chemicals</CardTitle>
              <Image 
                src="/logo.png" 
                alt="QCC" 
                width={32} 
                height={32} 
                className="w-7 h-7 md:w-8 md:h-8 rounded-full object-contain flex-shrink-0"
              />
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-xl md:text-2xl font-bold text-foreground mb-0.5 md:mb-1">{stats.totalChemicals}</div>
              <p className="text-xs text-muted-foreground line-clamp-1">Active in inventory</p>
              <p className="text-xs text-primary font-medium mt-2">Click for details →</p>
            </CardContent>
          </Card>

          {/* Low Stock Card */}
          <Card 
            className="shadow-sm hover:shadow-lg transition-all duration-200 border-border bg-card cursor-pointer hover:scale-105 transform"
            onClick={() => { setSelectedMetric('lowstock'); setMetricsDialogOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 md:pb-3">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground line-clamp-1">Low Stock</CardTitle>
              <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-destructive/10 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="h-3.5 md:h-4 w-3.5 md:w-4 text-destructive" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-xl md:text-2xl font-bold text-destructive mb-0.5 md:mb-1">{stats.lowStockItems}</div>
              <p className="text-xs text-muted-foreground line-clamp-1">Below minimum</p>
              <p className="text-xs text-destructive font-medium mt-2">Click for details →</p>
            </CardContent>
          </Card>

          {/* Expiring Card */}
          <Card 
            className="shadow-sm hover:shadow-lg transition-all duration-200 border-border bg-card cursor-pointer hover:scale-105 transform"
            onClick={() => { setSelectedMetric('expiring'); setMetricsDialogOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 md:pb-3">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground line-clamp-1">Expiring</CardTitle>
              <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-warning/10 flex items-center justify-center flex-shrink-0">
                <TrendingUp className="h-3.5 md:h-4 w-3.5 md:w-4 text-warning" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-xl md:text-2xl font-bold text-warning mb-0.5 md:mb-1">{stats.expiringItems}</div>
              <p className="text-xs text-muted-foreground line-clamp-1">In 30 days</p>
              <p className="text-xs text-warning font-medium mt-2">Click for details →</p>
            </CardContent>
          </Card>

          {/* Locations Card */}
          <Card 
            className="shadow-sm hover:shadow-lg transition-all duration-200 border-border bg-card cursor-pointer hover:scale-105 transform"
            onClick={() => { setSelectedMetric('locations'); setMetricsDialogOpen(true) }}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 md:pb-3">
              <CardTitle className="text-xs md:text-sm font-medium text-muted-foreground line-clamp-1">Locations</CardTitle>
              <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-secondary/10 flex items-center justify-center flex-shrink-0">
                <Users className="h-3.5 md:h-4 w-3.5 md:w-4 text-secondary" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-xl md:text-2xl font-bold text-secondary mb-0.5 md:mb-1">{stats.totalLocations}</div>
              <p className="text-xs text-muted-foreground line-clamp-1">Active storage</p>
              <p className="text-xs text-secondary font-medium mt-2">Click for details →</p>
            </CardContent>
          </Card>
        </div>

        {/* Modules & Content */}
        <Card className="shadow-sm border-border bg-card">
          <Tabs value={activeTab || (isAdmin ? "expiration" : isInspectionTeamMember ? "batch-inspection" : "issuance")} onValueChange={setActiveTab} className="w-full">
            <div className="border-b border-border px-3 md:px-6 pt-4 md:pt-6 overflow-x-auto">
              <TabsList className="flex flex-wrap gap-1 bg-muted/50 p-1 h-auto w-full justify-start">
                {isStaff ? (
                  <>
                    <TabsTrigger value="notifications" className="text-xs md:text-sm py-2">
                      <Bell className="h-3 w-3 mr-1" />
                      Notifications
                    </TabsTrigger>
                    <TabsTrigger value="stock-levels" className="text-xs md:text-sm py-2">
                      Stock
                    </TabsTrigger>
                    <TabsTrigger value="usage-tracking" className="text-xs md:text-sm py-2">
                      Usage
                    </TabsTrigger>
                    <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Confirmations
                    </TabsTrigger>
                    <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                      Requisitions
                    </TabsTrigger>
                  </>
                ) : isInspectionTeamMember ? (
                  // Inspection team sees Batch Inspection + Confirmations + Requisitions
                  // Research Staff additionally sees Confirmations for their oversight role
                  <>
                    <TabsTrigger value="batch-inspection" className="text-xs md:text-sm py-2">
                      <ClipboardCheck className="h-3 w-3 mr-1" />
                      Batch Inspection
                    </TabsTrigger>
                    {isResearchStaff && (
                      <>
                        <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Confirmations
                        </TabsTrigger>
                        <TabsTrigger value="incoming-issuances" className="text-xs md:text-sm py-2">
                          <Truck className="h-3 w-3 mr-1" />
                          My Issuances
                        </TabsTrigger>
                      </>
                    )}
                    <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                      Requisitions
                    </TabsTrigger>
                  </>
                ) : isSecurityOfficer ? (
                  // Security Officer has read-only access to: Confirmations, Transfers, Reports, Approvals, Audit Logs, Batch Inspection, Requisitions
                  <>
                    <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Confirmations
                    </TabsTrigger>
                    <TabsTrigger value="transfers" className="text-xs md:text-sm py-2">
                      <ArrowRightLeft className="h-3 w-3 mr-1" />
                      Transfers
                    </TabsTrigger>
                    <TabsTrigger value="reports-allocations" className="text-xs md:text-sm py-2">
                      Reports
                    </TabsTrigger>
                    <TabsTrigger value="approval" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Approvals
                    </TabsTrigger>
                    <TabsTrigger value="audit-logs" className="text-xs md:text-sm py-2">
                      <Shield className="h-3 w-3 mr-1" />
                      Audit Logs
                    </TabsTrigger>
                    <TabsTrigger value="batch-inspection" className="text-xs md:text-sm py-2">
                      <ClipboardCheck className="h-3 w-3 mr-1" />
                      Batch Inspection
                    </TabsTrigger>
                    <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                      Requisitions
                    </TabsTrigger>
                  </>
                ) : isDistrictOfficer ? (
                  // District Officer has notifications, confirmations, stock, approval, transfer, and workflow tabs
                  <>
                    <TabsTrigger value="notifications" className="text-xs md:text-sm py-2">
                      <Bell className="h-3 w-3 mr-1" />
                      Notifications
                    </TabsTrigger>
                    <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Confirmations
                    </TabsTrigger>
                    <TabsTrigger value="stock-levels" className="text-xs md:text-sm py-2">
                      <Package className="h-3 w-3 mr-1" />
                      Stock
                    </TabsTrigger>
                    <TabsTrigger value="transfers" className="text-xs md:text-sm py-2">
                      <ArrowRightLeft className="h-3 w-3 mr-1" />
                      Transfers
                    </TabsTrigger>
                    <TabsTrigger value="approval" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Approvals
                    </TabsTrigger>
                    <TabsTrigger value="digital-requisitions" className="text-xs md:text-sm py-2">
                      Approval Workflow
                    </TabsTrigger>
                    <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                      Requisitions
                    </TabsTrigger>
                  </>
                ) : isZonalOfficer ? (
                  // Zonal Officer has notifications, confirmations, stock, transfers, approvals, and requisitions tabs
                  <>
                    <TabsTrigger value="notifications" className="text-xs md:text-sm py-2">
                      <Bell className="h-3 w-3 mr-1" />
                      Notifications
                    </TabsTrigger>
                    <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Confirmations
                    </TabsTrigger>
                    <TabsTrigger value="stock-levels" className="text-xs md:text-sm py-2">
                      <Package className="h-3 w-3 mr-1" />
                      Stock
                    </TabsTrigger>
                    <TabsTrigger value="transfers" className="text-xs md:text-sm py-2">
                      <ArrowRightLeft className="h-3 w-3 mr-1" />
                      Transfers
                    </TabsTrigger>
                    <TabsTrigger value="approval" className="text-xs md:text-sm py-2">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Approvals
                    </TabsTrigger>
                    <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                      Requisitions
                    </TabsTrigger>
                  </>
                ) : (
                  <>
                    {/* Regional Manager has all tabs: Notifications, Stock, Transfers, Approvals, Approval Workflow, Requisitions */}
                    {!isAdmin && isRegionalManager && (
                      <>
                        <TabsTrigger value="notifications" className="text-xs md:text-sm py-2">
                          <Bell className="h-3 w-3 mr-1" />
                          Notifications
                        </TabsTrigger>
                        <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Confirmations
                        </TabsTrigger>
                        <TabsTrigger value="stock-levels" className="text-xs md:text-sm py-2">
                          <Package className="h-3 w-3 mr-1" />
                          Stock
                        </TabsTrigger>
                        <TabsTrigger value="transfers" className="text-xs md:text-sm py-2">
                          <ArrowRightLeft className="h-3 w-3 mr-1" />
                          Transfers
                        </TabsTrigger>
                        <TabsTrigger value="approval" className="text-xs md:text-sm py-2">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Approvals
                        </TabsTrigger>
                        <TabsTrigger value="digital-requisitions" className="text-xs md:text-sm py-2">
                          Approval Workflow
                        </TabsTrigger>
                        <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                          Requisitions
                        </TabsTrigger>
                      </>
                    )}

                    {/* Chemical Inventory tab - ADMIN ONLY */}
                    {/* Removed from all non-admin roles per user request */}

                    {/* Issuance — Keepers, Regional/District store users (full); HO Executive, HO Account Head (view-only) */}
                    {!isAdmin && (isKeeperRole || isRegionalOrDistrictStoreUser || isHeadOfficeExecutive || isHeadOfficeAccountHead) && (
                      <TabsTrigger value="issuance" className="text-xs md:text-sm py-2">
                        Issuance {(isHeadOfficeExecutive || isHeadOfficeAccountHead) && <span className="ml-1 text-[10px] text-muted-foreground">(View)</span>}
                      </TabsTrigger>
                    )}

                    {/* Confirmations — Keepers, Regional/District store users ONLY (NOT HO Executive or HO Account Head) */}
                    {!isAdmin && (isKeeperRole || isRegionalOrDistrictStoreUser) && !isHeadOfficeExecutive && !isHeadOfficeAccountHead && (
                      <TabsTrigger value="confirmations" className="text-xs md:text-sm py-2">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Confirmations
                      </TabsTrigger>
                    )}

                    {/* Transfers — Regional/District Keepers + HO roles (but NOT Regional Manager as they already have it) */}
                    {!isAdmin && canSeeTransfersTab && !isRegionalManager && (
                      <TabsTrigger value="transfers" className="text-xs md:text-sm py-2">
                        <ArrowRightLeft className="h-3 w-3 mr-1" />
                        Transfers
                      </TabsTrigger>
                    )}

                    {/* Inventory Management tab - ADMIN ONLY */}
                    {/* Chemical Inventory removed from all non-admin roles per user request */}

                    {/* Approval Tab — HO Head of Department, HO Executive, HO Account Head (Regional Manager already has it) */}
                    {!isAdmin && canSeeApprovalTab && !isRegionalManager && (
                      <TabsTrigger value="approval" className="text-xs md:text-sm py-2">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Approvals
                      </TabsTrigger>
                    )}

                    {/* Requisitions tab — HOD sees pending dept requisitions for their approval */}
                    {!isAdmin && isHOHeadOfDepartment && (
                      <TabsTrigger value="requisitions" className="text-xs md:text-sm py-2">
                        Requisitions
                      </TabsTrigger>
                    )}

                    {/* My Staff tab — RM, HOD, DO, Zonal Officer can manage their staff */}
                    {(isRegionalManager || isHOHeadOfDepartment || isDistrictOfficer || isZonalOfficer) && (
                      <TabsTrigger value="my-staff" className="text-xs md:text-sm py-2">
                        <Users className="h-3 w-3 mr-1" />
                        My Staff
                      </TabsTrigger>
                    )}

                    {/* Receipts tab removed — Issuance tab covers the same functionality */}

                    {/* Expiration — Admin, HO Executive, HO Central Keeper */}
                    {canSeeExpirationTab && (
                      <TabsTrigger value="expiration" className="text-xs md:text-sm py-2">
                        Expiration
                      </TabsTrigger>
                    )}

                  {/* Batch Inspection — Multi-party joint inspection */}
                  {(user?.user_roles?.name === "Audit" || user?.user_roles?.name === "Procurement" || user?.user_roles?.name === "Security" || user?.user_roles?.name === "User Department" || isHeadOfficeStorekeeper) && (
                    <TabsTrigger value="batch-inspection" className="text-xs md:text-sm py-2">
                      Batch Inspection
                    </TabsTrigger>
                  )}

                    {/* Tally Card — Head Office Central Storekeeper only */}
                    {isHOCentralKeeper && (
                      <TabsTrigger value="tally-cards" className="text-xs md:text-sm py-2">
                        Tally Cards
                      </TabsTrigger>
                    )}

                    {isKeeper && !isHeadOfficeExecutive && !isHeadOfficeAccountHead && (
                      <TabsTrigger value="requisitions-management" className="text-xs md:text-sm py-2">
                        Requisitions
                      </TabsTrigger>
                    )}

                    {/* Analytics Tab — SK (Keeper), Executive, Account Head, HOD */}
                    {(isKeeperRole || isHeadOfficeExecutive || isHeadOfficeAccountHead || isHOHeadOfDepartment) && (
                      <TabsTrigger value="analytics-dashboard" className="text-xs md:text-sm py-2">
                        <TrendingUp className="h-3 w-3 mr-1" />
                        Analytics
                      </TabsTrigger>
                    )}

                    {/* Admin-only tabs */}
                    {isAdmin && (
                      <>
                        <TabsTrigger value="chemicals" className="text-xs md:text-sm py-2">
                          <Package className="h-3 w-3 mr-1" />
                          Chemical & Inventory
                        </TabsTrigger>
                        <TabsTrigger value="suppliers" className="text-xs md:text-sm py-2">
                          Suppliers
                        </TabsTrigger>
                        <TabsTrigger value="users" className="text-xs md:text-sm py-2">
                          Users
                        </TabsTrigger>
                        <TabsTrigger value="departments" className="text-xs md:text-sm py-2">
                          Departments
                        </TabsTrigger>
                        <TabsTrigger value="regions" className="text-xs md:text-sm py-2">
                          Regions
                        </TabsTrigger>
                        <TabsTrigger value="zones" className="text-xs md:text-sm py-2">
                          Zones
                        </TabsTrigger>
                        <TabsTrigger value="locations" className="text-xs md:text-sm py-2">
                          Locations
                        </TabsTrigger>
                        <TabsTrigger value="backup" className="text-xs md:text-sm py-2">
                          Backup
                        </TabsTrigger>
                        <TabsTrigger value="audit-logs" className="text-xs md:text-sm py-2">
                          <Shield className="h-3 w-3 mr-1" />
                          Audit Logs
                        </TabsTrigger>
                      </>
                    )}
                  </>
                )}
              </TabsList>
            </div>

            <div className="p-3 md:p-6">
              {isStaff && (
                <>
                  <TabsContent value="notifications" className="mt-0 space-y-4">
                    <ModernNotificationSystem />
                  </TabsContent>
                  <TabsContent value="stock-levels" className="mt-0 space-y-4">
                    <StaffStockDashboard />
                  </TabsContent>
                  <TabsContent value="usage-tracking" className="mt-0 space-y-4">
                    <ChemicalUsageTracker />
                  </TabsContent>
                  <TabsContent value="confirmations" className="mt-0 space-y-4">
                    <IssuanceConfirmation />
                  </TabsContent>
                  <TabsContent value="requisitions" className="mt-0 space-y-4">
                    <ChemicalRequisitionForm
                      onStartIssuance={() => {}}
                      isHOD={false}
                    />
                  </TabsContent>
                </>
              )}
              {/* Inspection team sees only their 2 tabs */}
              {isInspectionTeamMember && (
                <>
                  <TabsContent value="batch-inspection" className="mt-0 space-y-4">
                    <InspectionTeamConfirmation />
                  </TabsContent>
                  {/* Research Staff Confirmations tab — confirms chemicals issued to them */}
                  {isResearchStaff && (
                    <TabsContent value="confirmations" className="mt-0 space-y-4">
                      <IssuanceConfirmation />
                    </TabsContent>
                  )}
                  <TabsContent value="requisitions" className="mt-0 space-y-4">
                    <ChemicalRequisitionForm
                      onStartIssuance={() => {}}
                      isHOD={false}
                    />
                  </TabsContent>
                </>
              )}

              {/* Security Officer has read-only access */}
              {isSecurityOfficer && (
                <>
                  <TabsContent value="confirmations" className="mt-0 space-y-4">
                    <IssuanceConfirmation />
                  </TabsContent>
                  <TabsContent value="transfers" className="mt-0 space-y-4">
                    <InterTransferWorkflow />
                  </TabsContent>
                  <TabsContent value="reports-allocations" className="mt-0 space-y-4">
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-lg font-semibold mb-4">Reports</h3>
                        <CustomReports />
                      </div>
                    </div>
                  </TabsContent>
                  <TabsContent value="approval" className="mt-0 space-y-4">
                    <HOExecutiveApprovals />
                  </TabsContent>
                  <TabsContent value="audit-logs" className="mt-0 space-y-4">
                    <AuditTrailViewer />
                  </TabsContent>
                  <TabsContent value="batch-inspection" className="mt-0 space-y-4">
                    <BatchInspectionRequest />
                  </TabsContent>
                  <TabsContent value="requisitions" className="mt-0 space-y-4">
                    <ChemicalRequisitionForm
                      onStartIssuance={() => {}}
                      isHOD={false}
                    />
                  </TabsContent>
                </>
              )}
              {/* District Officer has notifications, confirmations, stock, approval workflow tabs */}
              {isDistrictOfficer && (
                <>
                  <TabsContent value="notifications" className="mt-0 space-y-4">
                    <ModernNotificationSystem />
                  </TabsContent>
                  <TabsContent value="confirmations" className="mt-0 space-y-4">
                    <IssuanceConfirmation />
                  </TabsContent>
                  <TabsContent value="stock-levels" className="mt-0 space-y-4">
                    <StaffStockDashboard />
                  </TabsContent>
                  <TabsContent value="transfers" className="mt-0 space-y-4">
                    <StockTransfer />
                  </TabsContent>
                  <TabsContent value="approval" className="mt-0 space-y-4">
                    <HOExecutiveApprovals />
                  </TabsContent>
                  <TabsContent value="digital-requisitions" className="mt-0 space-y-4">
                    <DigitalRequisitionWorkflow />
                  </TabsContent>
                  <TabsContent value="requisitions" className="mt-0 space-y-4">
                    <ChemicalRequisitionForm
                      onStartIssuance={() => {}}
                      isHOD={false}
                    />
                  </TabsContent>
                </>
              )}
              {/* Zonal Officer has notifications, confirmations, stock, transfers, approvals, and requisitions tabs */}
              {isZonalOfficer && (
                <>
                  <TabsContent value="notifications" className="mt-0 space-y-4">
                    <ModernNotificationSystem />
                  </TabsContent>
                  <TabsContent value="confirmations" className="mt-0 space-y-4">
                    <IssuanceConfirmation />
                  </TabsContent>
                  <TabsContent value="stock-levels" className="mt-0 space-y-4">
                    <StaffStockDashboard />
                  </TabsContent>
                  <TabsContent value="transfers" className="mt-0 space-y-4">
                    <StockTransfer />
                  </TabsContent>
                  <TabsContent value="approval" className="mt-0 space-y-4">
                    <HOExecutiveApprovals />
                  </TabsContent>
                  <TabsContent value="requisitions" className="mt-0 space-y-4">
                    <ChemicalRequisitionForm
                      onStartIssuance={() => {}}
                      isHOD={false}
                    />
                  </TabsContent>
                </>
              )}
              {!isStaff && !isInspectionTeamMember && !isSecurityOfficer && !isDistrictOfficer && !isZonalOfficer && (
                <>
                  {/* Notifications — Regional Manager */}
                  {isRegionalManager && (
                    <TabsContent value="notifications" className="mt-0 space-y-4">
                      <ModernNotificationSystem />
                    </TabsContent>
                  )}

                  {/* Stock — Regional Manager sees stock for all locations in their region */}
                  {isRegionalManager && (
                    <TabsContent value="stock-levels" className="mt-0 space-y-4">
                      <StaffStockDashboard />
                    </TabsContent>
                  )}

                  {/* Confirmations — Regional Manager */}
                  {isRegionalManager && (
                    <TabsContent value="confirmations" className="mt-0 space-y-4">
                      <IssuanceConfirmation />
                    </TabsContent>
                  )}

                  {/* Issuance — read-only for HO Executive and HO Account Head */}
                  {(isKeeperRole || isRegionalOrDistrictStoreUser || isHeadOfficeExecutive || isHeadOfficeAccountHead) && (
                    <TabsContent value="issuance" className="mt-0 space-y-4">
                      <IssuanceTracking
                        readOnly={isHeadOfficeExecutive || isHeadOfficeAccountHead}
                        prePopulateRequisition={prePopulateIssuanceRequisition}
                        onPrePopulateConsumed={() => setPrePopulateIssuanceRequisition(null)}
                      />
                    </TabsContent>
                  )}

                  {/* Confirmations — Keepers, Regional/District store users + Research Staff (confirm chemicals issued to them) */}
                  {(isKeeperRole || isRegionalOrDistrictStoreUser || isResearchStaff) && !isHeadOfficeExecutive && !isHeadOfficeAccountHead && (
                    <TabsContent value="confirmations" className="mt-0 space-y-4">
                      <IssuanceConfirmation />
                    </TabsContent>
                  )}

                  {/* Incoming Issuances — Staff see chemicals issued to them for confirmation */}
                  {isResearchStaff && (
                    <TabsContent value="incoming-issuances" className="mt-0 space-y-4">
                      <StaffIncomingIssuances />
                    </TabsContent>
                  )}

                  {/* Transfers — HO Executive can approve here (writable approval tab) */}
                  {canSeeTransfersTab && (
                    <TabsContent value="transfers" className="mt-0 space-y-4">
                      <InterTransferWorkflow />
                    </TabsContent>
                  )}

                  {/* Approval Tab — Role-based component rendering */}
                  {/* HOD sees HODApprovals for department staff requisitions */}
                  {/* Other approvers (HO Executive, HO Account Head, Regional Manager, etc.) see HOExecutiveApprovals */}
                  {canSeeApprovalTab && (
                    <TabsContent value="approval" className="mt-0 space-y-4">
                      {isHOHeadOfDepartment ? (
                        <HODApprovals user={user} department={user?.department || ""} />
                      ) : (
                        <HOExecutiveApprovals />
                      )}
                    </TabsContent>
                  )}

                  {/* Receipts tab removed — Issuance tab covers the same data */}

                  {canSeeExpirationTab && (
                    <TabsContent value="expiration" className="mt-0 space-y-4">
                      <ExpirationMonitoring />
                    </TabsContent>
                  )}

                  {/* Batch Inspection Module — Inspection team + Research Staff */}
                  {(user?.user_roles?.name === "Audit" || user?.user_roles?.name === "Procurement" || user?.user_roles?.name === "Security" || user?.user_roles?.name === "Security Officer" || user?.user_roles?.name === "User Department" || isHeadOfficeStorekeeper || isResearchStaff) && (
                    <TabsContent value="batch-inspection" className="mt-0 space-y-4">
                      <BatchInspectionRequest />
                    </TabsContent>
                  )}

                  {/* Tally Card System — Head Office Central Storekeeper only */}
                  {isHOCentralKeeper && (
                    <TabsContent value="tally-cards" className="mt-0 space-y-4">
                      <TallyCardSystem />
                    </TabsContent>
                  )}

                  {/* Digital Requisition Workflow — Regional Manager & HO Executive only */}
                  {!isAdmin && (isRegionalManager || isHeadOfficeExecutive || isHeadOfficeAccountHead || isHOHeadOfDepartment) && (
                    <TabsContent value="digital-requisitions" className="mt-0 space-y-4">
                      <DigitalRequisitionWorkflow />
                    </TabsContent>
                  )}

                  {/* Regional Manager Transfer Tab — for initiating regional stock transfers */}
                  {!isAdmin && isRegionalManager && (
                    <TabsContent value="regional-transfers" className="mt-0 space-y-4">
                      <RegionalStockTransfer />
                    </TabsContent>
                  )}

                  {/* District Store Keeper Transfer Tab — for initiating district transfers */}
                  {!isAdmin && (user?.user_roles?.name === "District Store Keeper") && (
                    <TabsContent value="regional-transfers" className="mt-0 space-y-4">
                      <StockTransfer />
                    </TabsContent>
                  )}

                  {/* Restock Requests Tab — for District Officers, Zonal Officers, Regional Managers */}
                  {(isDistrictOfficer || isZonalOfficer || isRegionalManager) && (
                    <TabsContent value="restock-requests" className="mt-0 space-y-4">
                      <StockRestockRequest />
                    </TabsContent>
                  )}

                  {/* My Staff Tab — for RM, HOD, DO, Zonal Officer */}
                  {(isRegionalManager || isHOHeadOfDepartment || isDistrictOfficer || isZonalOfficer) && (
                    <TabsContent value="my-staff" className="mt-0 space-y-4">
                      <div className="space-y-4">
                        <div>
                          <h2 className="text-xl font-semibold text-foreground">My Staff</h2>
                          <p className="text-sm text-muted-foreground">
                            View staff usage and manage staff in your location
                          </p>
                        </div>
                        <Tabs defaultValue="usage-dashboard" className="w-full">
                          <TabsList className="grid w-full max-w-md grid-cols-2">
                            <TabsTrigger value="usage-dashboard" className="text-xs md:text-sm">
                              <TrendingUp className="h-3 w-3 mr-1" />
                              Usage Dashboard
                            </TabsTrigger>
                            <TabsTrigger value="staff-list" className="text-xs md:text-sm">
                              <Users className="h-3 w-3 mr-1" />
                              Staff Management
                            </TabsTrigger>
                          </TabsList>
                          <TabsContent value="usage-dashboard" className="mt-4">
                            <ModernStaffUsageDashboard />
                          </TabsContent>
                          <TabsContent value="staff-list" className="mt-4">
                            <UserManagement staffMode={true} />
                          </TabsContent>
                        </Tabs>
                      </div>
                    </TabsContent>
                  )}

                  {/* Restock Transfer Confirmation Tab — for Store Keepers */}
                  {isKeeper && (
                    <TabsContent value="restock-transfers" className="mt-0 space-y-4">
                      <RestockTransferConfirmation />
                    </TabsContent>
                  )}

                  {/* Requisitions Management — Merged Issue Chemicals + Requisitions into single tab with nested tabs */}
                  {isKeeper && !isHeadOfficeExecutive && !isHeadOfficeAccountHead && (
                    <TabsContent value="requisitions-management" className="mt-0 space-y-4">
                      <RequisitionsManagement
                        isHOD={isHOHeadOfDepartment}
                        onStartIssuance={(reqId) => { setPreselectedRequisitionId(reqId); setActiveTab("requisitions-management") }}
                        preselectedRequisitionId={preselectedRequisitionId}
                        user={user}
                        department={user?.department}
                        isHOCentralKeeper={isHOCentralKeeper}
                        isRegionalKeeper={isRegionalKeeper}
                      />
                    </TabsContent>
                  )}

                  {/* Analytics Dashboard — SK, Executive, Account Head, HOD */}
                  {(isKeeperRole || isHeadOfficeExecutive || isHeadOfficeAccountHead || isHOHeadOfDepartment) && (
                    <TabsContent value="analytics-dashboard" className="mt-0 space-y-4">
                      <CombinedAnalyticsDashboard
                        isHeadOfficeKeeper={isHOCentralKeeper}
                        isExecutive={isHeadOfficeExecutive}
                        isAccountHead={isHeadOfficeAccountHead}
                        isHOD={isHOHeadOfDepartment}
                        isRegionalKeeper={isRegionalKeeper}
                        isDistrictKeeper={isDistrictOfficer}
                        isZonalOfficer={isZonalOfficer}
                        userLocationId={user?.location_id}
                        userRegionId={user?.region_id}
                        userZoneId={user?.zone_id}
                      />
                    </TabsContent>
                  )}


                  {(isAdmin || user?.user_roles?.name === "Central Store Head Officer") && (
                    <>
                      <TabsContent value="suppliers" className="mt-0 space-y-4">
                        <SupplierManagement searchTerm={debouncedSearchTerm} />
                      </TabsContent>

                      <TabsContent value="chemicals" className="mt-0 space-y-4">
                        <Tabs defaultValue="inventory" className="w-full">
                          <TabsList className="mb-4 flex-wrap">
                            <TabsTrigger value="inventory" className="text-xs md:text-sm">
                              <Package className="h-3 w-3 mr-1" />
                              Inventory Overview
                            </TabsTrigger>
                            <TabsTrigger value="manage" className="text-xs md:text-sm">
                              Manage Chemicals
                            </TabsTrigger>
                            <TabsTrigger value="stock" className="text-xs md:text-sm">
                              Stock Management
                            </TabsTrigger>
                            <TabsTrigger value="batch-approval" className="text-xs md:text-sm">
                              <ThumbsUp className="h-3 w-3 mr-1" />
                              Batch Approvals
                            </TabsTrigger>
                          </TabsList>

                          <TabsContent value="inventory" className="mt-0">
                            <ChemicalList
                              searchTerm={debouncedSearchTerm}
                              onStatsUpdate={loadDashboardStats}
                            />
                          </TabsContent>

                          <TabsContent value="manage" className="mt-0">
                            <Card className="shadow-sm border-gray-200">
                              <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                  <Package className="h-5 w-5 text-primary" />
                                  Chemical Management
                                </CardTitle>
                                <CardDescription>Manage chemical catalog, add/edit chemicals, and import/export data</CardDescription>
                                <div className="flex gap-2 mt-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={async () => {
                                      const supabase = createClient();
                                      const { data, error } = await supabase.from("chemicals").select("*");
                                      if (error) {
                                        alert("Error exporting chemicals: " + error.message);
                                        return;
                                      }
                                      const csvRows = [
                                        ["id", "name", "measurement_unit", "description", "safety_notes", "active", "created_at", "updated_at"],
                                        ...(data || []).map((c) => [
                                          c.id,
                                          c.name,
                                          c.measurement_unit,
                                          c.description,
                                          c.safety_notes,
                                          c.active,
                                          c.created_at,
                                          c.updated_at,
                                        ]),
                                      ];
                                      const csvContent = csvRows.map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
                                      const blob = new Blob([csvContent], { type: "text/csv" });
                                      const url = window.URL.createObjectURL(blob);
                                      const a = document.createElement("a");
                                      a.href = url;
                                      a.download = "chemicals.csv";
                                      document.body.appendChild(a);
                                      a.click();
                                      document.body.removeChild(a);
                                      window.URL.revokeObjectURL(url);
                                    }}
                                  >
                                    Export CSV
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    asChild
                                  >
                                    <label>
                                      Import CSV
                                      <input
                                        type="file"
                                        accept=".csv"
                                        style={{ display: "none" }}
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          const text = await file.text();
                                          const lines = text.split("\n").filter(Boolean);
                                          const [header, ...rows] = lines;
                                          const columns = header.split(",").map((h) => h.replace(/"/g, "").trim());
                                          const chemicals = rows.map((row) => {
                                            const values = row.split(",").map((v) => v.replace(/"/g, "").trim());
                                            const obj = {};
                                            columns.forEach((col, idx) => {
                                              obj[col] = values[idx];
                                            });
                                            return obj;
                                          });
                                          const supabase = createClient();
                                          const { error } = await supabase.from("chemicals").insert(chemicals);
                                          if (error) {
                                            alert("Error importing chemicals: " + error.message);
                                          } else {
                                            alert("Chemicals imported successfully!");
                                            loadDashboardStats();
                                          }
                                        }}
                                      />
                                    </label>
                                  </Button>
                                </div>
                              </CardHeader>
                              <CardContent>
                                <ChemicalList
                                  searchTerm={searchTerm}
                                  onStatsUpdate={loadDashboardStats}
                                  showAddDialog={showAddDialog}
                                  setShowAddDialog={setShowAddDialog}
                                />
                              </CardContent>
                            </Card>
                          </TabsContent>

                          <TabsContent value="stock" className="mt-0">
                            <InventoryManagementCombined />
                          </TabsContent>

                          <TabsContent value="batch-approval" className="mt-0">
                            <AdminBatchApprovalTab />
                          </TabsContent>
                        </Tabs>
                      </TabsContent>
                    </>
                  )}
                </>
              )}

              {isAdmin && (
                    <>
                      <TabsContent value="users" className="mt-0 space-y-4">
                        <Card className="shadow-sm border-gray-200">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Users className="h-5 w-5 text-primary" />
                              User Management
                            </CardTitle>
                            <CardDescription>Manage system users and their roles</CardDescription>
                          </CardHeader>
                          <CardContent>
                            <UserManagement />
                          </CardContent>
                        </Card>
                      </TabsContent>

                      <TabsContent value="departments" className="mt-0 space-y-4">
                        <DepartmentManagement />
                      </TabsContent>

                      <TabsContent value="regions" className="mt-0 space-y-4">
                        <RegionManagement />
                      </TabsContent>

                      <TabsContent value="zones" className="mt-0 space-y-4">
                        <ZoneManagement />
                      </TabsContent>

                      <TabsContent value="locations" className="mt-0 space-y-4">
                        <LocationManagement />
                      </TabsContent>

                      <TabsContent value="backup" className="mt-0 space-y-4">
                        <DatabaseBackup />
                      </TabsContent>

                      <TabsContent value="audit-logs" className="mt-0 space-y-4">
                        <Card className="shadow-sm border-gray-200">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Shield className="h-5 w-5 text-primary" />
                              Audit Logs
                            </CardTitle>
                            <CardDescription>System activity log and user actions tracking</CardDescription>
                          </CardHeader>
                          <CardContent>
                            <AuditTrailViewer />
                          </CardContent>
                        </Card>
                      </TabsContent>
                    </>
                  )}

            </div>
          </Tabs>
        </Card>
      </main>

      {/* Dialogs */}
      <AddChemicalDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        onSuccess={() => {
          setShowAddDialog(false)
          loadDashboardStats()
        }}
      />
      <UserProfileDialog open={showProfileDialog} onOpenChange={setShowProfileDialog} user={user} />

      {/* Metrics Details Dialog */}
      <Dialog open={metricsDialogOpen} onOpenChange={setMetricsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedMetric === 'chemicals' && 'Total Chemicals'}
              {selectedMetric === 'lowstock' && 'Low Stock Items'}
              {selectedMetric === 'expiring' && 'Expiring Items'}
              {selectedMetric === 'locations' && 'Active Locations'}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {selectedMetric === 'chemicals' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Active chemicals currently in inventory</p>
                <div className="bg-slate-50 rounded-lg p-4">
                  <p className="text-4xl font-bold text-foreground">{stats.totalChemicals}</p>
                  <p className="text-xs text-muted-foreground mt-2">Tracked across {stats.totalLocations} locations</p>
                </div>
              </div>
            )}
            
            {selectedMetric === 'lowstock' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Chemicals currently below minimum stock levels</p>
                <div className="bg-red-50 rounded-lg p-4 flex items-start justify-between">
                  <div>
                    <p className="text-4xl font-bold text-destructive">{stats.lowStockItems}</p>
                    <p className="text-xs text-destructive/75 mt-1">Items require immediate replenishment</p>
                  </div>
                </div>
                {stats.lowStockDetails && stats.lowStockDetails.length > 0 ? (
                  <div className="border rounded-lg bg-white max-h-72 overflow-y-auto divide-y">
                    {stats.lowStockDetails.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between p-3 hover:bg-red-50/50">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground truncate">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.location}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="text-xs font-semibold text-destructive">{item.current_stock} {item.unit}</p>
                          <p className="text-xs text-muted-foreground">Min: {item.minimum_level} {item.unit}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center p-8 text-muted-foreground border rounded-lg bg-slate-50">
                    <p className="text-sm">All stock levels are above minimum thresholds</p>
                  </div>
                )}
                <Alert>
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                  <AlertDescription>
                    Place purchase orders promptly to avoid operational disruption.
                  </AlertDescription>
                </Alert>
              </div>
            )}
            
            {selectedMetric === 'expiring' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Chemical batches expiring within the next 30 days</p>
                <div className="bg-amber-50 rounded-lg p-4">
                  <p className="text-4xl font-bold text-warning">{stats.expiringItems}</p>
                  <p className="text-xs text-warning/75 mt-1">Batches expiring — prioritize for immediate issuance</p>
                </div>
                {stats.expiringDetails && stats.expiringDetails.length > 0 ? (
                  <div className="border rounded-lg bg-white max-h-72 overflow-y-auto divide-y">
                    {stats.expiringDetails.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between p-3 hover:bg-amber-50/50">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground truncate">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.location} &middot; Batch: {item.batch_number}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="text-xs font-semibold text-amber-700">
                            {new Date(item.expiry_date).toLocaleDateString('en-GB')}
                          </p>
                          <p className={`text-xs font-medium ${item.days_remaining <= 7 ? 'text-destructive' : 'text-amber-600'}`}>
                            {item.days_remaining <= 0 ? 'Expired' : `${item.days_remaining}d left`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center p-8 text-muted-foreground border rounded-lg bg-slate-50">
                    <p className="text-sm">No items expiring within the next 30 days</p>
                  </div>
                )}
                <Alert>
                  <TrendingUp className="h-4 w-4 text-warning" />
                  <AlertDescription>
                    Issue expiring batches first (FEFO) to minimise waste and ensure regulatory compliance.
                  </AlertDescription>
                </Alert>
              </div>
            )}
            
            {selectedMetric === 'locations' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Active storage and distribution locations</p>
                <div className="bg-blue-50 rounded-lg p-4">
                  <p className="text-4xl font-bold text-secondary">{stats.totalLocations}</p>
                  <p className="text-xs text-secondary/75 mt-1">Active locations across all regions and districts</p>
                </div>
                {stats.locationDetails && stats.locationDetails.length > 0 ? (
                  <div className="border rounded-lg bg-white max-h-72 overflow-y-auto divide-y">
                    {stats.locationDetails.map((loc: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between p-3 hover:bg-blue-50/50">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground truncate">{loc.name}</p>
                          <p className="text-xs text-muted-foreground capitalize">{loc.type} &middot; {loc.region}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="text-xs font-semibold text-secondary">{loc.chemical_count}</p>
                          <p className="text-xs text-muted-foreground">chemicals</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center p-8 text-muted-foreground border rounded-lg bg-slate-50">
                    <p className="text-sm">No location data available</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button onClick={() => setMetricsDialogOpen(false)} variant="outline" className="w-full">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Onboarding Guide - Accessible via notification bell */}
      <UserOnboardingWorkflow
        open={showOnboardingGuide}
        onOpenChange={setShowOnboardingGuide}
        userRole={user?.user_roles?.name || "Unknown"}
        userLocation={user?.qcc_locations?.name || "Central Store"}
        locationRegion={user?.qcc_regions?.name || "National"}
      />
    </div>
  )
}
