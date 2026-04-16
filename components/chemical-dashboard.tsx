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
import { Search, AlertTriangle, TrendingUp, Users, LogOut, Bell, Package, Mail, Moon, Sun, Globe, MapPin, CheckCircle2, ArrowRightLeft, Shield, HelpCircle, ClipboardCheck, Truck, ThumbsUp, BarChart3, Activity, FileText, Workflow } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { UserProfileDialog } from "@/components/user-profile-dialog"
import { ModuleLoadingFallback } from "@/components/module-loading-fallback"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { isCentralKeeperRole, normalizeRoleName } from "@/lib/role-utils"
import { PermissionGuard } from "@/components/permission-guard"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { NotificationDropdown } from "@/components/notification-dropdown"
import { UserOnboardingWorkflow } from "@/components/user-onboarding-workflow"
import { AdminBatchApprovalTab } from "@/components/admin-batch-approval-tab"
import StaffChemicalUsageAnalytics from "@/components/staff-chemical-usage-analytics"
import { ChemicalUsageTracker } from "@/components/chemical-usage-tracker"

// Lazy loaded modules using dynamic imports with loading fallback
const LoadingFallback = () => <ModuleLoadingFallback />

// Core dashboard modules
const ChemicalList = dynamic(() => import("@/components/chemical-list").then(mod => mod.ChemicalList), { loading: LoadingFallback, ssr: false })
const IssuanceTracking = dynamic(() => import("@/components/issuance-tracking").then(mod => ({ default: mod.IssuanceTracking })), { loading: LoadingFallback, ssr: false })
const ExpirationMonitoring = dynamic(() => import("@/components/expiration-monitoring").then(mod => ({ default: mod.ExpirationMonitoring })), { loading: LoadingFallback, ssr: false })
const AnalyticsDashboard = dynamic(() => import("@/components/analytics-dashboard").then(mod => ({ default: mod.AnalyticsDashboard })), { loading: LoadingFallback, ssr: false })
const AdminModulesDashboard = dynamic(() => import("@/components/admin-modules-dashboard").then(mod => ({ default: mod.AdminModulesDashboard })), { loading: LoadingFallback, ssr: false })
const ModernStaffUsageDashboard = dynamic(() => import("./modern-staff-usage-dashboard").then(mod => ({ default: mod.ModernStaffUsageDashboard })), { loading: LoadingFallback, ssr: false })
const StaffStockDashboard = dynamic(() => import("@/components/staff-stock-dashboard").then(mod => ({ default: mod.StaffStockDashboard })), { loading: LoadingFallback, ssr: false })
const NotificationCenter = dynamic(() => import("@/components/notification-center").then(mod => ({ default: mod.NotificationCenter })), { loading: LoadingFallback, ssr: false })
const UserManagement = dynamic(() => import("@/components/user-management").then(mod => ({ default: mod.UserManagement })), { loading: LoadingFallback, ssr: false })
const ResearchStaffBatchView = dynamic(() => import("@/components/research-staff-batch-view").then(mod => ({ default: mod.ResearchStaffBatchView })), { loading: LoadingFallback, ssr: false })
const ResearchStaffBatchPreparation = dynamic(() => import("@/components/research-staff-batch-preparation").then(mod => ({ default: mod.ResearchStaffBatchPreparation })), { loading: LoadingFallback, ssr: false })

// Issuance and confirmation modules
const IssuanceConfirmation = dynamic(() => import("@/components/issuance-confirmation").then(mod => ({ default: mod.IssuanceConfirmation })), { loading: LoadingFallback, ssr: false })

// Batch and Inspection modules
const InspectionTeamConfirmation = dynamic(() => import("@/components/inspection-team-confirmation").then(mod => ({ default: mod.InspectionTeamConfirmation })), { loading: LoadingFallback, ssr: false })
const BatchInspectionRequest = dynamic(() => import("@/components/batch-inspection-request").then(mod => ({ default: mod.BatchInspectionRequest })), { loading: LoadingFallback, ssr: false })

// Workflow modules
const ChemicalRequisitionForm = dynamic(() => import("@/components/chemical-requisition-form").then(mod => ({ default: mod.ChemicalRequisitionForm })), { loading: LoadingFallback, ssr: false })
const InterTransferWorkflow = dynamic(() => import("@/components/inter-transfer-workflow").then(mod => ({ default: mod.InterTransferWorkflow })), { loading: LoadingFallback, ssr: false })
const StockTransfer = dynamic(() => import("@/components/stock-transfer").then(mod => ({ default: mod.StockTransfer })), { loading: LoadingFallback, ssr: false })
const DigitalRequisitionWorkflow = dynamic(() => import("@/components/digital-requisition-workflow").then(mod => ({ default: mod.DigitalRequisitionWorkflow })), { loading: LoadingFallback, ssr: false })
const RequisitionsManagement = dynamic(() => import("@/components/requisitions-management").then(mod => ({ default: mod.RequisitionsManagement })), { loading: LoadingFallback, ssr: false })
const KeeperRequestCenter = dynamic(() => import("@/components/keeper-request-center").then(mod => ({ default: mod.KeeperRequestCenter })), { loading: LoadingFallback, ssr: false })
const ChemicalProcurementQueue = dynamic(() => import("@/components/chemical-procurement-queue").then(mod => ({ default: mod.ChemicalProcurementQueue })), { loading: LoadingFallback, ssr: false })
const CentralKeeperTransferPage = dynamic(() => import("@/components/central-keeper-transfer-page").then(mod => ({ default: mod.CentralKeeperTransferPage })), { loading: LoadingFallback, ssr: false })
const ApproverStockIntelligenceDialog = dynamic(() => import("@/components/approver-stock-intelligence-dialog").then(mod => ({ default: mod.ApproverStockIntelligenceDialog })), { loading: LoadingFallback, ssr: false })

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
  activeInventoryDetails?: Array<{
    name: string
    location: string
    current_stock: number
    unit?: string
  }>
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

type MetricType = "active" | "low" | "expiring" | "locations"

export function ChemicalDashboard({ onShowWorkflowGuide }: { onShowWorkflowGuide?: () => void }) {
  const router = useRouter()
  const { user, logout, hasPermission, isRole, isAdmin, isCentralKeeper, isRegionalKeeper, isDistrictKeeper } = useAuth()
  const normalizedRoleName = normalizeRoleName(user?.user_roles?.name)
  const isHOCentralKeeperRole = isCentralKeeperRole(user?.user_roles?.name)
  const isKeeper = isDistrictKeeper || isRegionalKeeper || isHOCentralKeeperRole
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
  const [selectedUsageIssuanceId, setSelectedUsageIssuanceId] = useState<number | undefined>(undefined)
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null)
  const [metricsDialogOpen, setMetricsDialogOpen] = useState(false)
  const [metricDetailsLoading, setMetricDetailsLoading] = useState(false)
  const [loadedMetricDetails, setLoadedMetricDetails] = useState<Record<MetricType, boolean>>({
    active: false,
    low: false,
    expiring: false,
    locations: false,
  })
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false)
  const [stockIntelDialogOpen, setStockIntelDialogOpen] = useState(false)
  const [stockIntelAtRiskCount, setStockIntelAtRiskCount] = useState<number>(0)
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0)

  const getUserInitials = useCallback(() => {
    const firstName = ""
    const lastName = ""
    const fullName = String(user?.full_name || "").trim()

    if (firstName || lastName) {
      const first = firstName.charAt(0)
      const last = lastName.charAt(0)
      return `${first}${last}`.toUpperCase() || "U"
    }

    if (fullName) {
      const parts = fullName.split(/\s+/).filter(Boolean)
      const first = parts[0]?.charAt(0) || ""
      const last = parts.length > 1 ? parts[parts.length - 1]?.charAt(0) || "" : ""
      return `${first}${last}`.toUpperCase() || first.toUpperCase() || "U"
    }

    const email = String(user?.email || "")
    return email ? email.charAt(0).toUpperCase() : "U"
  }, [user])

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

  const isKeeperRole = isKeeper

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
      const userRegionId = user?.region_id
      const userLocationId = user?.location_id
      
      return allUsers.filter((u: any) => {
        if (u.location_id === userLocationId) return true
        if (u.region_id === userRegionId) return true
        if (u.user_roles?.name === "Head Office Executive") return true
        return false
      })
    }

    return allUsers
  }, [user, isHeadOfficeExecutive, isRegionalOrDistrictStoreUser, isKeeperRole])

  const isHOCentralKeeper = isHOCentralKeeperRole
  const isResearchStaff = user?.user_roles?.name?.toLowerCase().includes("research") || false
  const isHeadOfficeStorekeeper = isHOCentralKeeperRole || user?.user_roles?.name === "HO Storekeeper"
  const isHeadOfficeAccountHead = user?.user_roles?.name === "Head Office Account Head"
  const isHOHeadOfDepartment = user?.user_roles?.name?.toLowerCase().includes("head of department") || user?.user_roles?.name?.toLowerCase().includes("hod")
  const roleName = user?.user_roles?.name || ""
  const isRegionalStoreKeeperRole = roleName === "Regional Store Keeper"
  const isRegionalManagerRole = roleName === "Regional Manager"
  const isDistrictOfficerRole = roleName === "District Officer"
  const isZonalOfficerRole = roleName === "Zonal Officer" || roleName === "Zonal Head"
  const isAuditInspectorRole = roleName === "Audit Inspector"
  const isProcurementInspectorRole = roleName === "Procurement Inspector"
  const isSecurityInspectorRole = roleName === "Security Inspector"
  const isSecurityRole = roleName === "Security Role"
  const isUserDepartmentInspectorRole = roleName === "User Department Inspector"
  const isAnyBatchInspectorRole = isAuditInspectorRole || isProcurementInspectorRole || isSecurityInspectorRole || isSecurityRole || isUserDepartmentInspectorRole
  const isResearchStaffRole = roleName === "Research Staff" || roleName.toLowerCase().includes("research")
  const isHeadOfficeStaffRole = roleName === "Head Office Staff"
  const isRegionalStaffRole = roleName === "Regional Staff"
  const isDistrictStaffRole = roleName === "District Staff"
  const isAnyStaffRole = isHeadOfficeStaffRole || isRegionalStaffRole || isDistrictStaffRole
  const fixedLocationAnalyticsScope = (isDistrictOfficerRole || isZonalOfficerRole)
    ? user?.location_id
    : undefined
  const canMonitorStaffUsage = isHeadOfficeExecutive || isHeadOfficeAccountHead || isHOCentralKeeperRole || isHeadOfDepartment || isAdmin
  const isApproverRole = isHeadOfficeExecutive || isHeadOfficeAccountHead || isHeadOfDepartment || isRegionalManagerRole || isDistrictOfficerRole || isZonalOfficerRole
  const isStoreKeeperDashboardRole = isHeadOfficeStorekeeper || isRegionalStoreKeeperRole
  const canSendGlobalMessage = useMemo(() => {
    const roles = new Set([
      "admin",
      "regional manager",
      "head office executive",
      "head office account head",
      "head office head of department",
    ])
    return roles.has(normalizedRoleName) || isHOCentralKeeperRole
  }, [normalizedRoleName, isHOCentralKeeperRole])
  const rolePermissions = useMemo(() => {
    const raw = user?.user_roles?.permissions
    if (!raw) return {} as Record<string, unknown>
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw) as Record<string, unknown>
      } catch {
        return {} as Record<string, unknown>
      }
    }
    if (typeof raw === "object") {
      return raw as Record<string, unknown>
    }
    return {} as Record<string, unknown>
  }, [user?.user_roles?.permissions])

  const canSeeTabByPermission = useCallback((tabKey: string, fallback: boolean) => {
    const key = `tab_${tabKey}`
    const value = rolePermissions[key]
    if (typeof value === "boolean") {
      return value
    }
    return fallback
  }, [rolePermissions])

  const canSeeExpirationTab = isAdmin || isHeadOfficeExecutive || isHOCentralKeeper
  const canAccessBatchInspection = isAnyBatchInspectorRole || isResearchStaffRole || isAdmin || isHeadOfficeStorekeeper
  const canAccessAdminModules = isAdmin
  const canAccessStockIntelligence = useMemo(() => {
    const approverRoles = new Set([
      "head office executive",
      "head office account head",
      "head office head of department",
      "regional manager",
      "district officer",
      "zonal officer",
      "zonal head",
    ])
    return approverRoles.has(normalizedRoleName)
  }, [normalizedRoleName])

  useEffect(() => {
    const loadStockIntelSummary = async () => {
      if (!canAccessStockIntelligence || !user?.id) {
        setStockIntelAtRiskCount(0)
        return
      }

      try {
        const params = new URLSearchParams({ userId: String(user.id) })
        const response = await fetch(`/api/approvals/stock-intelligence?${params.toString()}`)
        if (!response.ok) {
          setStockIntelAtRiskCount(0)
          return
        }

        const result = await response.json()
        setStockIntelAtRiskCount(Number(result?.summary?.atRiskCount || 0))
      } catch {
        setStockIntelAtRiskCount(0)
      }
    }

    void loadStockIntelSummary()
    const intervalId = window.setInterval(() => {
      void loadStockIntelSummary()
    }, 30000)

    return () => window.clearInterval(intervalId)
  }, [canAccessStockIntelligence, user?.id, stockIntelDialogOpen])

  useEffect(() => {
    const loadUnreadNotifications = async () => {
      if (!user?.id) {
        setUnreadNotificationCount(0)
        return
      }

      try {
        const response = await fetch(`/api/notifications/auth?userId=${user.id}`)
        if (!response.ok) {
          setUnreadNotificationCount(0)
          return
        }

        const json = await response.json()
        const notifications = Array.isArray(json?.notifications)
          ? json.notifications
          : Array.isArray(json)
            ? json
            : []
        const unread = notifications.filter((n: any) => n?.is_read === false).length
        setUnreadNotificationCount(unread)
      } catch {
        setUnreadNotificationCount(0)
      }
    }

    void loadUnreadNotifications()
    const intervalId = window.setInterval(() => {
      void loadUnreadNotifications()
    }, 60000)

    return () => window.clearInterval(intervalId)
  }, [user?.id])

  const getTabBadgeCount = useCallback((tab: string) => {
    if (tab === "notifications") return unreadNotificationCount
    if (tab === "stock") return stats.lowStockItems
    return 0
  }, [unreadNotificationCount, stats.lowStockItems])

  const withNotificationsByDefault = (tabs: string[]) => {
    // Every role should see Notifications except HO Executive and HO Account Head.
    if (isHeadOfficeExecutive || isHeadOfficeAccountHead) return tabs
    if (tabs.includes("notifications")) return tabs
    return ["notifications", ...tabs]
  }

  const visibleTabs = useMemo(() => {
    if (isAdmin) {
      return withNotificationsByDefault(["admin", "procurement"])
    }

    if (isHeadOfficeExecutive) {
      return ["issuance", "transfers", "approvals", "procurement", "usage", "expiration", "analytics"]
    }

    if (isHeadOfficeAccountHead) {
      return ["issuance", "transfers", "approvals", "procurement", "usage", "analytics"]
    }

    if (isHeadOfDepartment) {
      return withNotificationsByDefault(["approvals", "requisitions", "my-staff", "staff-analytics"])
    }

    if (isRegionalManagerRole) {
      return withNotificationsByDefault(["confirmations", "stock", "transfers", "approvals", "approval-workflow", "requisitions", "my-staff"])
    }

    if (isHeadOfficeStorekeeper) {
      return withNotificationsByDefault(["issuance", "transfers", "requisitions", "keeper-requests", "procurement", "expiration", "batch-inspection", "analytics"])
    }

    if (isRegionalStoreKeeperRole) {
      return ["issuance", "confirmations", "transfers", "requisitions", "analytics"]
    }

    if (isDistrictOfficerRole) {
      return ["notifications", "confirmations", "stock", "transfers", "approvals", "approval-workflow", "requisitions"]
    }

    if (isZonalOfficerRole) {
      return ["notifications", "confirmations", "stock", "transfers", "approvals", "requisitions"]
    }

    if (isAnyBatchInspectorRole) {
      return withNotificationsByDefault(["batch-inspection", "requisitions"])
    }

    if (isResearchStaffRole) {
      return withNotificationsByDefault(["batch-inspection", "confirmations", "requisitions"])
    }

    if (isAnyStaffRole) {
      return withNotificationsByDefault(["usage", "confirmations", "requisitions"])
    }

    return withNotificationsByDefault(["requisitions"])
  }, [
    isAdmin,
    isHeadOfficeExecutive,
    isHeadOfficeAccountHead,
    isHeadOfDepartment,
    isRegionalManagerRole,
    isHeadOfficeStorekeeper,
    isRegionalStoreKeeperRole,
    isDistrictOfficerRole,
    isZonalOfficerRole,
    isAuditInspectorRole,
    isProcurementInspectorRole,
    isSecurityInspectorRole,
    isSecurityRole,
    isUserDepartmentInspectorRole,
    isAnyBatchInspectorRole,
    isResearchStaffRole,
    isAnyStaffRole,
    isHOCentralKeeperRole,
  ])

  useEffect(() => {
    if (!activeTab || !visibleTabs.includes(activeTab)) {
      setActiveTab(visibleTabs[0] || "issuance")
    }
  }, [activeTab, visibleTabs])

  useEffect(() => {
    if (activeTab !== "usage") {
      setSelectedUsageIssuanceId(undefined)
    }
  }, [activeTab])

  useEffect(() => {
    const openTransferApprovals = () => {
      if (visibleTabs.includes("transfers")) {
        setActiveTab("transfers")
      }
    }

    window.addEventListener("qcc-open-transfer-approvals", openTransferApprovals)
    return () => window.removeEventListener("qcc-open-transfer-approvals", openTransferApprovals)
  }, [visibleTabs])

  const mobilePrimaryTabs = useMemo(() => {
    const preferredOrder = ["notifications", "requisitions", "usage", "issuance", "stock", "confirmations", "approvals", "transfers", "approval-workflow", "keeper-requests", "procurement", "analytics", "my-staff", "batch-inspection", "admin"]
    return preferredOrder.filter((tab) => visibleTabs.includes(tab))
  }, [visibleTabs])

  const tabLabelMap: Record<string, string> = {
    notifications: "Notifications",
    issuance: "Issuance",
    usage: "Usage",
    stock: "Stock",
    analytics: "Analytics",
    "staff-analytics": "Staff Analytics",
    transfers: "Transfers",
    approvals: "Approvals",
    "approval-workflow": "Approval Workflow",
    "my-staff": "My Staff",
    expiration: "Expiration",
    "batch-inspection": "Batch Inspection",
    "keeper-requests": "Keeper Requests",
    procurement: "Need To Buy",
    requisitions: "Requisitions",
    admin: "Admin",
  }

  // Fetch dashboard stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const supabase = createClient()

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

  const openMetricDetails = useCallback(async (metric: MetricType) => {
    setSelectedMetric(metric)
    setMetricsDialogOpen(true)

    if (loadedMetricDetails[metric]) return

    try {
      setMetricDetailsLoading(true)
      const supabase = createClient()

      if (metric === "active") {
        const { data, error } = await supabase
          .from("chemical_stock")
          .select("chemical_id,current_stock,chemicals(name,measurement_unit),qcc_locations(name)")
          .gt("current_stock", 0)
          .order("current_stock", { ascending: false })
          .limit(120)

        if (error) throw error

        const activeInventoryDetails = (data || []).map((row: any) => ({
          name: (row.chemicals as any)?.name || "Unknown Chemical",
          location: (row.qcc_locations as any)?.name || "Unknown Location",
          current_stock: Number(row.current_stock || 0),
          unit: (row.chemicals as any)?.measurement_unit || "",
        }))

        setStats((prev) => ({ ...prev, activeInventoryDetails }))
      }

      if (metric === "low") {
        const { data, error } = await supabase
          .from("chemical_stock")
          .select("current_stock,minimum_stock,chemicals(name,measurement_unit),qcc_locations(name)")
          .not("minimum_stock", "is", null)
          .order("current_stock", { ascending: true })
          .limit(200)

        if (error) throw error

        const lowStockDetails = (data || [])
          .filter((row: any) => Number(row.current_stock || 0) <= Number(row.minimum_stock || 0))
          .map((row: any) => ({
            name: row.chemicals?.name || "Unknown Chemical",
            location: row.qcc_locations?.name || "Unknown Location",
            current_stock: Number(row.current_stock || 0),
            minimum_level: Number(row.minimum_stock || 0),
            unit: row.chemicals?.measurement_unit || "",
          }))

        setStats((prev) => ({ ...prev, lowStockDetails }))
      }

      if (metric === "expiring") {
        const today = new Date()
        const in30Days = new Date(today)
        in30Days.setDate(today.getDate() + 30)
        const todayStr = today.toISOString().split("T")[0]
        const in30DaysStr = in30Days.toISOString().split("T")[0]

        const { data: receipts, error: receiptsError } = await supabase
          .from("chemical_receipts")
          .select("chemical_id,location_id,number_of_units,expiry_date,batch_number")
          .gte("expiry_date", todayStr)
          .lte("expiry_date", in30DaysStr)
          .order("expiry_date", { ascending: true })
          .limit(200)

        if (receiptsError) throw receiptsError

        const chemicalIds = Array.from(new Set((receipts || []).map((item: any) => item.chemical_id).filter(Boolean)))
        const locationIds = Array.from(new Set((receipts || []).map((item: any) => item.location_id).filter(Boolean)))

        const [chemicalsResult, locationsResult] = await Promise.all([
          chemicalIds.length
            ? supabase.from("chemicals").select("id,name,measurement_unit").in("id", chemicalIds)
            : Promise.resolve({ data: [], error: null } as any),
          locationIds.length
            ? supabase.from("qcc_locations").select("id,name").in("id", locationIds)
            : Promise.resolve({ data: [], error: null } as any),
        ])

        if (chemicalsResult.error) throw chemicalsResult.error
        if (locationsResult.error) throw locationsResult.error

        const chemicalsMap = new Map((chemicalsResult.data || []).map((item: any) => [item.id, item]))
        const locationsMap = new Map((locationsResult.data || []).map((item: any) => [item.id, item]))

        const expiringDetails = (receipts || []).map((item: any) => {
          const expiryDate = new Date(item.expiry_date)
          const daysRemaining = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
          const chemical = chemicalsMap.get(item.chemical_id) as any
          const location = locationsMap.get(item.location_id) as any

          return {
            name: chemical?.name || "Unknown Chemical",
            expiry_date: item.expiry_date,
            location: location?.name || "Unknown Location",
            quantity: Number(item.number_of_units || 0),
            unit: chemical?.measurement_unit || "",
            batch_number: item.batch_number || "N/A",
            days_remaining: daysRemaining,
          }
        })

        setStats((prev) => ({ ...prev, expiringDetails }))
      }

      if (metric === "locations") {
        const [locationsResult, activeStockResult] = await Promise.all([
          supabase
            .from("qcc_locations")
            .select("id,name,type,region_id")
            .eq("active", true)
            .order("name", { ascending: true }),
          supabase
            .from("chemical_stock")
            .select("location_id,chemical_id,current_stock")
            .gt("current_stock", 0),
        ])

        if (locationsResult.error) throw locationsResult.error
        if (activeStockResult.error) throw activeStockResult.error

        const stockByLocation = new Map<number, Set<number>>()
        for (const row of activeStockResult.data || []) {
          const locationId = Number(row.location_id)
          const chemicalId = Number(row.chemical_id)
          if (!stockByLocation.has(locationId)) stockByLocation.set(locationId, new Set<number>())
          stockByLocation.get(locationId)?.add(chemicalId)
        }

        const locationDetails = (locationsResult.data || []).map((location: any) => ({
          name: location.name || "Unknown Location",
          type: location.type || "Unknown",
          region: location.region_id ? `Region ${location.region_id}` : "-",
          chemical_count: stockByLocation.get(Number(location.id))?.size || 0,
        }))

        setStats((prev) => ({ ...prev, locationDetails }))
      }

      setLoadedMetricDetails((prev) => ({ ...prev, [metric]: true }))
    } catch (error) {
      console.error("[v0] Error loading metric details:", error)
    } finally {
      setMetricDetailsLoading(false)
    }
  }, [loadedMetricDetails])

  const metricLabelMap: Record<string, string> = {
    active: "Active in Inventory",
    low: "Below Minimum",
    expiring: "In 30 Days",
    locations: "Active Storage",
  }

  const renderRoleContent = () => {
    if (!user) return null

    const roleName = user?.user_roles?.name

    return (
      <>
        {/* Issuance Tab */}
        <TabsContent value="issuance" className="space-y-4">
          {isStoreKeeperDashboardRole || isHeadOfficeExecutive || isHeadOfficeAccountHead ? (
            <IssuanceTracking
              readOnly={isHeadOfficeExecutive || isHeadOfficeAccountHead}
              prePopulateRequisition={prePopulateIssuanceRequisition}
              onPrePopulateConsumed={() => setPrePopulateIssuanceRequisition(null)}
            />
          ) : (
            <div className="text-center p-8 text-gray-500">
              You don&apos;t have access to this section
            </div>
          )}
        </TabsContent>

        {/* Usage Tab */}
        <TabsContent value="usage" className="space-y-4">
          {isAnyStaffRole ? (
            <ChemicalUsageTracker issuanceId={selectedUsageIssuanceId} />
          ) : canMonitorStaffUsage ? (
            <StaffChemicalUsageAnalytics />
          ) : (
            <div className="text-center p-8 text-gray-500">
              You don&apos;t have access to this section
            </div>
          )}
        </TabsContent>

        {/* Notifications Tab */}
        <TabsContent value="notifications" className="space-y-4">
          <NotificationCenter />
        </TabsContent>

        {/* Stock Tab */}
        <TabsContent value="stock" className="space-y-4">
          <StaffStockDashboard />
        </TabsContent>

        {/* Confirmations Tab */}
        <TabsContent value="confirmations" className="space-y-4">
          {roleName?.includes("Inspection") ? (
            <InspectionTeamConfirmation />
          ) : (
            <IssuanceConfirmation onUseChemical={(issuanceId: number) => {
              setSelectedUsageIssuanceId(issuanceId)
              setActiveTab("usage")
            }} />
          )}
        </TabsContent>

        {/* Transfers Tab */}
        <TabsContent value="transfers" className="space-y-4">
          {isHOCentralKeeper ? (
            <CentralKeeperTransferPage />
          ) : isRegionalStoreKeeperRole ? (
            <RegionalStockTransfer />
          ) : isHeadOfficeExecutive || isHeadOfficeAccountHead || isRegionalManagerRole || isDistrictOfficerRole || isZonalOfficerRole ? (
            <StockTransfer />
          ) : (
            <div className="text-center p-8 text-gray-500">
              You don&apos;t have access to this section
            </div>
          )}
        </TabsContent>

        {/* Approvals Tab */}
        {isApproverRole && (
          <TabsContent value="approvals" className="space-y-4">
            {isHeadOfDepartment ? (
              <HODApprovals user={user} department={user?.department || ""} />
            ) : (
              <HOExecutiveApprovals />
            )}
          </TabsContent>
        )}

        {/* Approval Workflow Tab */}
        <TabsContent value="approval-workflow" className="space-y-4">
          <DigitalRequisitionWorkflow />
        </TabsContent>

        {/* Expiration Tab */}
        {canSeeExpirationTab && (
          <TabsContent value="expiration" className="space-y-4">
            <ExpirationMonitoring />
          </TabsContent>
        )}

        {/* Batch Inspection Tab */}
        {canAccessBatchInspection && (
          <TabsContent value="batch-inspection" className="space-y-4">
            {isResearchStaffRole ? (
              <ResearchStaffBatchPreparation />
            ) : isAnyBatchInspectorRole ? (
              <InspectionTeamConfirmation />
            ) : (
              <BatchInspectionRequest />
            )}
          </TabsContent>
        )}

        {/* Requisitions Tab */}
        <TabsContent value="requisitions" className="space-y-4">
          {isHeadOfficeStorekeeper ? (
            <RequisitionsManagement
              user={user}
              isHOCentralKeeper={true}
            />
          ) : isRegionalStoreKeeperRole ? (
            <RequisitionsManagement
              user={user}
              isRegionalKeeper={true}
            />
          ) : (
            <ChemicalRequisitionForm />
          )}
        </TabsContent>

        {/* Keeper Requests Tab */}
        <TabsContent value="keeper-requests" className="space-y-4">
          <KeeperRequestCenter />
        </TabsContent>

        {/* Procurement Queue Tab */}
        <TabsContent value="procurement" className="space-y-4">
          <ChemicalProcurementQueue currentUserName={user?.full_name || user?.email || 'System User'} />
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4">
          {isHeadOfDepartment ? (
            <ModernStaffUsageDashboard fixedLocationId={fixedLocationAnalyticsScope} currentUser={user} />
          ) : (
            <AnalyticsDashboard fixedLocationId={fixedLocationAnalyticsScope} />
          )}
        </TabsContent>

        {/* My Staff Tab */}
        <TabsContent value="my-staff" className="space-y-4">
          <div className="rounded-lg border p-4 bg-card">
            <h3 className="text-lg font-semibold mb-3">My Staff</h3>
            <div className="grid grid-cols-1 gap-4">
              <UserManagement staffMode />
            </div>
          </div>
        </TabsContent>

        {/* Staff Chemical Usage Analytics Tab - For HOD, RM, DO */}
        <TabsContent value="staff-analytics" className="space-y-4">
          <StaffChemicalUsageAnalytics />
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
      <div className="border-b bg-card">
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
            {canSendGlobalMessage && (
              <Button
                variant="ghost"
                size="icon"
                title="Messaging"
                onClick={() => router.push("/messages")}
              >
                <Mail className="h-5 w-5" />
              </Button>
            )}
              <NotificationDropdown
                userId={user?.id}
                onShowOnboarding={() => setShowOnboardingGuide(true)}
              />
            <Badge variant="secondary" className="max-w-[200px] truncate" title={user?.user_roles?.name || "No role assigned"}>
              {user?.user_roles?.name || "No role assigned"}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </Button>
            {canAccessStockIntelligence && (
              <Button
                variant="ghost"
                size="icon"
                title="Approver stock intelligence"
                onClick={() => setStockIntelDialogOpen(true)}
                className="relative"
              >
                <Globe className="h-5 w-5" />
                {stockIntelAtRiskCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[10px] leading-5 text-center font-semibold">
                    {stockIntelAtRiskCount > 99 ? "99+" : stockIntelAtRiskCount}
                  </span>
                )}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              title={user?.user_roles?.name || "User profile"}
              onClick={() => setShowProfileDialog(true)}
            >
              <Avatar className="h-9 w-9 ring-2 ring-primary/25 shadow-sm">
                <AvatarFallback className="bg-gradient-to-br from-primary/20 to-primary/35 text-foreground font-semibold tracking-wide">
                  {getUserInitials()}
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
        <div className="mb-6 flex gap-3 sm:gap-4 overflow-x-auto pb-2">
          <Card className="min-w-[220px] flex-1 cursor-pointer transition-shadow hover:shadow-md" onClick={() => openMetricDetails("active")}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active in inventory</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalChemicals}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card className="min-w-[220px] flex-1 cursor-pointer transition-shadow hover:shadow-md" onClick={() => openMetricDetails("low")}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Below minimum</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{stats.lowStockItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card className="min-w-[220px] flex-1 cursor-pointer transition-shadow hover:shadow-md" onClick={() => openMetricDetails("expiring")}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">In 30 days</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{stats.expiringItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Click for details →</p>
            </CardContent>
          </Card>

          <Card className="min-w-[220px] flex-1 cursor-pointer transition-shadow hover:shadow-md" onClick={() => openMetricDetails("locations")}>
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
        <Tabs value={activeTab || visibleTabs[0] || "requisitions"} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="w-full h-auto p-1 bg-card border border-border flex gap-1 overflow-x-auto whitespace-nowrap justify-start">
            {visibleTabs.map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className="shrink-0 text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <span>{tabLabelMap[tab] || tab}</span>
                {getTabBadgeCount(tab) > 0 && (
                  <Badge
                    variant={tab === "stock" ? "destructive" : "secondary"}
                    className="ml-1 h-5 min-w-5 px-1 text-[10px] leading-5"
                  >
                    {getTabBadgeCount(tab) > 99 ? "99+" : getTabBadgeCount(tab)}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {renderRoleContent()}
        </Tabs>
      </div>

      {/* Mobile Bottom Navigation */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className={`grid gap-1 px-2 py-2 ${mobilePrimaryTabs.length <= 2 ? "grid-cols-2" : mobilePrimaryTabs.length <= 4 ? "grid-cols-4" : "grid-cols-5"}`}>
          {mobilePrimaryTabs.map((tab) => {
            const isActive = (activeTab || visibleTabs[0] || "requisitions") === tab
            const label =
              tab === "requisitions"
                ? "Request"
                : tab === "notifications"
                  ? "Alerts"
                : tab === "usage"
                  ? "Usage"
                  : tab === "issuance"
                    ? "Issue"
                    : tab === "stock"
                      ? "Stock"
                    : tab === "approvals"
                      ? "Approve"
                      : tab === "transfers"
                        ? "Transfer"
                        : tab === "approval-workflow"
                          ? "Workflow"
                          : tab === "keeper-requests"
                            ? "Requests"
                            : tab === "procurement"
                              ? "Buy"
                          : tab === "analytics"
                            ? "Analytics"
                            : tab === "staff-analytics"
                              ? "Staff"
                            : tab === "my-staff"
                              ? "Staff"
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
                {tab === "notifications" && <Bell className="h-4 w-4" />}
                {tab === "requisitions" && <FileText className="h-4 w-4" />}
                {tab === "usage" && <Activity className="h-4 w-4" />}
                {tab === "issuance" && <Package className="h-4 w-4" />}
                {tab === "stock" && <ClipboardCheck className="h-4 w-4" />}
                {tab === "approvals" && <ThumbsUp className="h-4 w-4" />}
                {tab === "transfers" && <ArrowRightLeft className="h-4 w-4" />}
                {tab === "approval-workflow" && <Workflow className="h-4 w-4" />}
                {tab === "keeper-requests" && <ClipboardCheck className="h-4 w-4" />}
                {tab === "procurement" && <Truck className="h-4 w-4" />}
                {tab === "analytics" && <BarChart3 className="h-4 w-4" />}
                {tab === "staff-analytics" && <BarChart3 className="h-4 w-4" />}
                {tab === "my-staff" && <Users className="h-4 w-4" />}
                {tab === "admin" && <Shield className="h-4 w-4" />}
                <span>{label}</span>
                {getTabBadgeCount(tab) > 0 && (
                  <span className="-mt-0.5 rounded-full bg-red-500 text-white text-[9px] px-1 min-w-4 text-center leading-4">
                    {getTabBadgeCount(tab) > 99 ? "99+" : getTabBadgeCount(tab)}
                  </span>
                )}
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
        onSuccess={() => {
          // Keep dialog contract satisfied; inventory refresh happens via existing tab workflows.
        }}
      />

      <ApproverStockIntelligenceDialog
        open={stockIntelDialogOpen}
        onOpenChange={setStockIntelDialogOpen}
        userId={user?.id ? String(user.id) : undefined}
      />

      <Dialog open={metricsDialogOpen} onOpenChange={setMetricsDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>{selectedMetric ? metricLabelMap[selectedMetric] : "Metric Details"}</DialogTitle>
            <DialogDescription>
              Breakdown of records that make up this dashboard value.
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-y-auto pr-1 space-y-2 text-sm">
            {metricDetailsLoading && <p className="text-muted-foreground">Loading details...</p>}

            {!metricDetailsLoading && selectedMetric === "active" && (stats.activeInventoryDetails || []).length === 0 && (
              <p className="text-muted-foreground">No active inventory rows found.</p>
            )}
            {!metricDetailsLoading && selectedMetric === "active" && (stats.activeInventoryDetails || []).map((item, index) => (
              <div key={`active-${index}`} className="rounded border p-2">
                <div className="font-medium">{item.name}</div>
                <div className="text-muted-foreground">{item.location}</div>
                <div>Stock: <span className="font-semibold">{item.current_stock} {item.unit || ""}</span></div>
              </div>
            ))}

            {!metricDetailsLoading && selectedMetric === "low" && (stats.lowStockDetails || []).length === 0 && (
              <p className="text-muted-foreground">No low stock items found.</p>
            )}
            {!metricDetailsLoading && selectedMetric === "low" && (stats.lowStockDetails || []).map((item, index) => (
              <div key={`low-${index}`} className="rounded border p-2">
                <div className="font-medium">{item.name}</div>
                <div className="text-muted-foreground">{item.location}</div>
                <div>
                  Current: <span className="font-semibold">{item.current_stock} {item.unit || ""}</span>
                  {" "}| Minimum: <span className="font-semibold">{item.minimum_level} {item.unit || ""}</span>
                </div>
              </div>
            ))}

            {!metricDetailsLoading && selectedMetric === "expiring" && (stats.expiringDetails || []).length === 0 && (
              <p className="text-muted-foreground">No expiring items in 30 days.</p>
            )}
            {!metricDetailsLoading && selectedMetric === "expiring" && (stats.expiringDetails || []).map((item, index) => (
              <div key={`exp-${index}`} className="rounded border p-2">
                <div className="font-medium">{item.name} {item.batch_number ? `(${item.batch_number})` : ""}</div>
                <div className="text-muted-foreground">{item.location}</div>
                <div>
                  Qty: <span className="font-semibold">{item.quantity} {item.unit || ""}</span>
                  {" "}| Expiry: <span className="font-semibold">{item.expiry_date}</span>
                  {" "}| Days left: <span className="font-semibold">{item.days_remaining ?? "-"}</span>
                </div>
              </div>
            ))}

            {!metricDetailsLoading && selectedMetric === "locations" && (stats.locationDetails || []).length === 0 && (
              <p className="text-muted-foreground">No active storage locations found.</p>
            )}
            {!metricDetailsLoading && selectedMetric === "locations" && (stats.locationDetails || []).map((item, index) => (
              <div key={`loc-${index}`} className="rounded border p-2">
                <div className="font-medium">{item.name}</div>
                <div className="text-muted-foreground">{item.type}</div>
                <div>Active chemicals: <span className="font-semibold">{item.chemical_count}</span></div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
