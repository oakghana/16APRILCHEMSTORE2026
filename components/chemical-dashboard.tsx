"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Search, Package, AlertTriangle, TrendingUp, Users, LogOut, Bell } from "lucide-react"
import { ChemicalList } from "@/components/chemical-list"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { IssuanceTracking } from "@/components/issuance-tracking"
import { ExpirationMonitoring } from "@/components/expiration-monitoring"
import { AnalyticsDashboard } from "@/components/analytics-dashboard"
import { UserManagement } from "@/components/user-management"
import { LocationManagement } from "@/components/location-management"
import { MonitoringDashboard } from "@/components/monitoring-dashboard"
import { LedgerReport } from "@/components/ledger-report"
import { InventoryModule } from "@/components/inventory-module"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { usePermissions } from "@/lib/permissions"
import { PermissionGuard } from "@/components/permission-guard"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"

interface DashboardStats {
  totalChemicals: number
  lowStockItems: number
  expiringItems: number
  totalLocations: number
}

export function ChemicalDashboard() {
  const { user, logout } = useAuth()
  const { hasPermission, dataFilter, isAdmin, isKeeper, isStaff, canAccessAssignedChemicals, canAccessStockLevels } =
    usePermissions()
  const [stats, setStats] = useState<DashboardStats>({
    totalChemicals: 0,
    lowStockItems: 0,
    expiringItems: 0,
    totalLocations: 0,
  })
  const [searchTerm, setSearchTerm] = useState("")
  const [showAddDialog, setShowAddDialog] = useState(false)

  const isKeeperRole = () => {
    return (
      user?.user_roles?.name === "District Store Keeper" ||
      user?.user_roles?.name === "Regional Store Keeper" ||
      user?.user_roles?.name === "Head Office Central Stores Keeper"
    )
  }

  useEffect(() => {
    loadDashboardStats()
  }, [])

  const loadDashboardStats = async () => {
    try {
      const supabase = createClient()

      let chemicalQuery = supabase.from("chemicals").select("*", { count: "exact", head: true }).eq("active", true)
      chemicalQuery = dataFilter.applyLocationFilter(chemicalQuery, "id")

      const { count: chemicalCount } = await chemicalQuery

      let stockQuery = supabase
        .from("chemical_stock")
        .select("*", { count: "exact", head: true })
        .lt("current_stock", "minimum_stock")
      stockQuery = dataFilter.applyLocationFilter(stockQuery, "location_id")

      const { count: lowStockCount } = await stockQuery

      const thirtyDaysFromNow = new Date()
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30)

      let expiringQuery = supabase
        .from("chemical_receipts")
        .select("*", { count: "exact", head: true })
        .lte("expiry_date", thirtyDaysFromNow.toISOString().split("T")[0])
      expiringQuery = dataFilter.applyLocationFilter(expiringQuery, "location_id")

      const { count: expiringCount } = await expiringQuery

      let locationQuery = supabase.from("qcc_locations").select("*", { count: "exact", head: true }).eq("active", true)
      locationQuery = dataFilter.applyLocationFilter(locationQuery, "id")

      const { count: locationCount } = await locationQuery

      setStats({
        totalChemicals: chemicalCount || 0,
        lowStockItems: lowStockCount || 0,
        expiringItems: expiringCount || 0,
        totalLocations: locationCount || 0,
      })
    } catch (error) {
      console.error("Error loading dashboard stats:", error)
    }
  }

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <header className="bg-white/95 backdrop-blur-sm border-b border-gray-200 px-4 py-3 md:px-6 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Package className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-foreground font-serif tracking-tight">QCC CHEMSTORE</h1>
                <p className="text-sm text-muted-foreground">Chemical Store Management</p>
              </div>
            </div>
            {user && (
              <div className="flex items-center gap-3 ml-4 pl-4 border-l border-gray-200">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">
                    {user.full_name
                      ?.split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden md:block">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{user.full_name}</span>
                    <Badge variant="secondary" className="text-xs px-2 py-0.5">
                      {user.user_roles?.name}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{user.qcc_locations?.name}</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-80">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search chemicals, batches, or locations..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-background/50 border-gray-200 focus:bg-background transition-colors"
              />
            </div>
            <Button size="sm" variant="outline" className="gap-2 bg-background/50 hover:bg-background">
              <Bell className="h-4 w-4" />
              <span className="hidden md:inline">Alerts</span>
            </Button>
            <Button size="sm" variant="outline" onClick={logout} className="gap-2 bg-background/50 hover:bg-background">
              <LogOut className="h-4 w-4" />
              <span className="hidden md:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="shadow-sm hover:shadow-lg transition-all duration-200 border-gray-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Chemicals</CardTitle>
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Package className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-2xl font-bold text-foreground mb-1">{stats.totalChemicals}</div>
              <p className="text-xs text-muted-foreground">Active chemicals in inventory</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm hover:shadow-lg transition-all duration-200 border-gray-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Low Stock Items</CardTitle>
              <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="h-4 w-4 text-destructive" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-2xl font-bold text-destructive mb-1">{stats.lowStockItems}</div>
              <p className="text-xs text-muted-foreground">Items below minimum stock</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm hover:shadow-lg transition-all duration-200 border-gray-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Expiring Soon</CardTitle>
              <div className="w-8 h-8 rounded-lg bg-warning/10 flex items-center justify-center">
                <TrendingUp className="h-4 w-4 text-warning" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-2xl font-bold text-warning mb-1">{stats.expiringItems}</div>
              <p className="text-xs text-muted-foreground">Expiring within 30 days</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm hover:shadow-lg transition-all duration-200 border-gray-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">Locations</CardTitle>
              <div className="w-8 h-8 rounded-lg bg-secondary/10 flex items-center justify-center">
                <Users className="h-4 w-4 text-secondary" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="text-2xl font-bold text-secondary mb-1">{stats.totalLocations}</div>
              <p className="text-xs text-muted-foreground">Active storage locations</p>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-sm border-gray-200 bg-white">
          <Tabs defaultValue={isStaff() ? "assigned-chemicals" : "stock"} className="w-full">
            <div className="border-b border-gray-200 px-6 pt-6">
              <TabsList className="grid w-full grid-cols-4 lg:grid-cols-9 lg:w-auto bg-muted/50 p-1 h-auto">
                {isStaff() ? (
                  <>
                    <TabsTrigger
                      value="assigned-chemicals"
                      className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                    >
                      My Chemicals
                    </TabsTrigger>
                    <TabsTrigger
                      value="stock-levels"
                      className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                    >
                      Stock Levels
                    </TabsTrigger>
                  </>
                ) : (
                  <>
                    <PermissionGuard module="chemical_stock" action="read">
                      <TabsTrigger
                        value="stock"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Stock
                      </TabsTrigger>
                    </PermissionGuard>
                    {isKeeperRole() && (
                      <TabsTrigger
                        value="issuance"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Issuance
                      </TabsTrigger>
                    )}
                    <PermissionGuard module="audit_trail" action="read">
                      <TabsTrigger
                        value="ledger"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Ledger
                      </TabsTrigger>
                    </PermissionGuard>
                    <PermissionGuard module="chemical_stock" action="read">
                      <TabsTrigger
                        value="inventory"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Inventory
                      </TabsTrigger>
                    </PermissionGuard>
                    <PermissionGuard module="audit_trail" action="read">
                      <TabsTrigger
                        value="analytics"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Analytics
                      </TabsTrigger>
                    </PermissionGuard>
                    <PermissionGuard module="expiry_dashboard" action="read">
                      <TabsTrigger
                        value="expiration"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Expiration
                      </TabsTrigger>
                    </PermissionGuard>
                    {(isAdmin() || user?.user_roles?.name === "Central Store Head Officer") && (
                      <>
                        <TabsTrigger
                          value="suppliers"
                          className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                        >
                          Suppliers
                        </TabsTrigger>
                        <TabsTrigger
                          value="chemicals"
                          className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                        >
                          Chemicals
                        </TabsTrigger>
                      </>
                    )}
                    {isAdmin() && (
                      <>
                        <TabsTrigger
                          value="users"
                          className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                        >
                          Users
                        </TabsTrigger>
                        <TabsTrigger
                          value="locations"
                          className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                        >
                          Locations
                        </TabsTrigger>
                      </>
                    )}
                    <PermissionGuard module="system_monitoring" action="read">
                      <TabsTrigger
                        value="monitoring"
                        className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                      >
                        Monitoring
                      </TabsTrigger>
                    </PermissionGuard>
                  </>
                )}
              </TabsList>
            </div>

            <div className="p-6">
              {isStaff() && (
                <>
                  <TabsContent value="assigned-chemicals" className="mt-0 space-y-4">
                    <Card className="shadow-sm border-gray-200">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Package className="h-5 w-5 text-primary" />
                          My Assigned Chemicals
                        </CardTitle>
                        <CardDescription>View chemicals assigned to you for management</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-center py-12">
                          <div className="text-center space-y-3">
                            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                              <Package className="h-8 w-8 text-muted-foreground" />
                            </div>
                            <p className="text-muted-foreground">No chemicals assigned to you yet</p>
                            <p className="text-xs text-muted-foreground">Contact your supervisor to assign chemicals</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="stock-levels" className="mt-0 space-y-4">
                    <Card className="shadow-sm border-gray-200">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <TrendingUp className="h-5 w-5 text-primary" />
                          Stock Levels
                        </CardTitle>
                        <CardDescription>View stock levels from your Store Keeper</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-center py-12">
                          <div className="text-center space-y-3">
                            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                              <TrendingUp className="h-8 w-8 text-muted-foreground" />
                            </div>
                            <p className="text-muted-foreground">Stock level monitoring available</p>
                            <p className="text-xs text-muted-foreground">View-only access to stock information</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>
                </>
              )}

              {!isStaff() && (
                <>
                  <PermissionGuard module="chemical_stock" action="read">
                    <TabsContent value="stock" className="mt-0 space-y-4">
                      <Card className="shadow-sm border-gray-200">
                        <CardHeader>
                          <CardTitle className="flex items-center gap-2">
                            <Package className="h-5 w-5 text-primary" />
                            Stock Management
                          </CardTitle>
                          <CardDescription>Monitor and manage chemical stock levels across locations</CardDescription>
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
                  </PermissionGuard>

                  {isKeeperRole() && (
                    <TabsContent value="issuance" className="mt-0 space-y-4">
                      <IssuanceTracking />
                    </TabsContent>
                  )}

                  <PermissionGuard module="audit_trail" action="read">
                    <TabsContent value="ledger" className="mt-0 space-y-4">
                      <LedgerReport />
                    </TabsContent>
                  </PermissionGuard>

                  <PermissionGuard module="chemical_stock" action="read">
                    <TabsContent value="inventory" className="mt-0 space-y-4">
                      <InventoryModule />
                    </TabsContent>
                  </PermissionGuard>

                  <PermissionGuard module="audit_trail" action="read">
                    <TabsContent value="analytics" className="mt-0 space-y-4">
                      <AnalyticsDashboard />
                    </TabsContent>
                  </PermissionGuard>

                  <PermissionGuard module="expiry_dashboard" action="read">
                    <TabsContent value="expiration" className="mt-0 space-y-4">
                      <ExpirationMonitoring />
                    </TabsContent>
                  </PermissionGuard>

                  {(isAdmin() || user?.user_roles?.name === "Central Store Head Officer") && (
                    <>
                      <TabsContent value="suppliers" className="mt-0 space-y-4">
                        <Card className="shadow-sm border-gray-200">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Package className="h-5 w-5 text-primary" />
                              Supplier Management
                            </CardTitle>
                            <CardDescription>Manage chemical suppliers and vendor information</CardDescription>
                          </CardHeader>
                          <CardContent>
                            <div className="flex items-center justify-center py-12">
                              <div className="text-center space-y-3">
                                <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                                  <Package className="h-8 w-8 text-muted-foreground" />
                                </div>
                                <p className="text-muted-foreground">Supplier management module</p>
                                <p className="text-xs text-muted-foreground">
                                  Add, edit, and manage chemical suppliers
                                </p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </TabsContent>

                      <TabsContent value="chemicals" className="mt-0 space-y-4">
                        <Card className="shadow-sm border-gray-200">
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <Package className="h-5 w-5 text-primary" />
                              Chemical Management
                            </CardTitle>
                            <CardDescription>Manage chemical catalog and specifications</CardDescription>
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
                    </>
                  )}

                  {isAdmin() && (
                    <>
                      <TabsContent value="users" className="mt-0 space-y-4">
                        <UserManagement />
                      </TabsContent>

                      <TabsContent value="locations" className="mt-0 space-y-4">
                        <LocationManagement />
                      </TabsContent>
                    </>
                  )}

                  <PermissionGuard module="system_monitoring" action="read">
                    <TabsContent value="monitoring" className="mt-0 space-y-4">
                      <MonitoringDashboard />
                    </TabsContent>
                  </PermissionGuard>
                </>
              )}
            </div>
          </Tabs>
        </Card>
      </main>

      <PermissionGuard module="chemicals" action="create">
        <AddChemicalDialog open={showAddDialog} onOpenChange={setShowAddDialog} onSuccess={loadDashboardStats} />
      </PermissionGuard>
    </div>
  )
}
