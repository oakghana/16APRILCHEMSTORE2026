"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Plus, Search, Package, AlertTriangle, TrendingUp, Users, LogOut, Bell } from "lucide-react"
import { ChemicalList } from "@/components/chemical-list"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { IssuanceTracking } from "@/components/issuance-tracking"
import { ExpirationMonitoring } from "@/components/expiration-monitoring"
import { AnalyticsDashboard } from "@/components/analytics-dashboard"
import { UserManagement } from "@/components/user-management"
import { LocationManagement } from "@/components/location-management"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"

interface DashboardStats {
  totalChemicals: number
  lowStockItems: number
  expiringItems: number
  totalLocations: number
}

export function ChemicalDashboard() {
  const { user, logout, isAdmin, isCentralKeeper } = useAuth()
  const [stats, setStats] = useState<DashboardStats>({
    totalChemicals: 0,
    lowStockItems: 0,
    expiringItems: 0,
    totalLocations: 0,
  })
  const [searchTerm, setSearchTerm] = useState("")
  const [showAddDialog, setShowAddDialog] = useState(false)

  useEffect(() => {
    loadDashboardStats()
  }, [])

  const loadDashboardStats = async () => {
    try {
      const { count: chemicalCount } = await createClient()
        .from("chemicals")
        .select("*", { count: "exact", head: true })
        .eq("active", true)

      const { count: lowStockCount } = await createClient()
        .from("chemical_stock")
        .select("*", { count: "exact", head: true })
        .lt("current_stock", "minimum_stock")

      const thirtyDaysFromNow = new Date()
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30)

      const { count: expiringCount } = await createClient()
        .from("chemical_receipts")
        .select("*", { count: "exact", head: true })
        .lte("expiry_date", thirtyDaysFromNow.toISOString().split("T")[0])

      const { count: locationCount } = await createClient()
        .from("qcc_locations")
        .select("*", { count: "exact", head: true })
        .eq("active", true)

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
    <div className="flex flex-col min-h-screen bg-background">
      <header className="bg-card/50 backdrop-blur-sm border-b border-border/50 px-4 py-3 md:px-6 slack-shadow">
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
              <div className="flex items-center gap-3 ml-4 pl-4 border-l border-border/50">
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
                className="pl-9 bg-background/50 border-border/50 focus:bg-background transition-colors"
              />
            </div>
            <Button size="sm" variant="outline" className="gap-2 bg-background/50 hover:bg-background">
              <Bell className="h-4 w-4" />
              <span className="hidden md:inline">Alerts</span>
            </Button>
            <Button size="sm" onClick={() => setShowAddDialog(true)} className="gap-2 bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4" />
              <span className="hidden md:inline">Add Chemical</span>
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
          <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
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

          <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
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

          <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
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

          <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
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

        <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
          <Tabs defaultValue="chemicals" className="w-full">
            <div className="border-b border-border/50 px-6 pt-6">
              <TabsList className="grid w-full grid-cols-4 lg:grid-cols-7 lg:w-auto bg-muted/50 p-1 h-auto">
                <TabsTrigger
                  value="chemicals"
                  className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                >
                  Chemicals
                </TabsTrigger>
                <TabsTrigger
                  value="stock"
                  className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                >
                  Stock
                </TabsTrigger>
                <TabsTrigger
                  value="issuance"
                  className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                >
                  Issuance
                </TabsTrigger>
                <TabsTrigger
                  value="expiration"
                  className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                >
                  Expiration
                </TabsTrigger>
                <TabsTrigger
                  value="analytics"
                  className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                >
                  Analytics
                </TabsTrigger>
                {(isAdmin || isCentralKeeper) && (
                  <TabsTrigger
                    value="users"
                    className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                  >
                    Users
                  </TabsTrigger>
                )}
                {(isAdmin || isCentralKeeper) && (
                  <TabsTrigger
                    value="locations"
                    className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2"
                  >
                    Locations
                  </TabsTrigger>
                )}
              </TabsList>
            </div>

            <div className="p-6">
              <TabsContent value="chemicals" className="mt-0 space-y-4">
                <ChemicalList searchTerm={searchTerm} onStatsUpdate={loadDashboardStats} />
              </TabsContent>

              <TabsContent value="stock" className="mt-0 space-y-4">
                <Card className="slack-shadow border-border/50">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Package className="h-5 w-5 text-primary" />
                      Stock Management
                    </CardTitle>
                    <CardDescription>Monitor and manage chemical stock levels across locations</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-center py-12">
                      <div className="text-center space-y-3">
                        <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                          <Package className="h-8 w-8 text-muted-foreground" />
                        </div>
                        <p className="text-muted-foreground">Stock management features coming soon...</p>
                        <Button variant="outline" size="sm">
                          Request Feature
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="issuance" className="mt-0 space-y-4">
                <IssuanceTracking />
              </TabsContent>

              <TabsContent value="expiration" className="mt-0 space-y-4">
                <ExpirationMonitoring />
              </TabsContent>

              <TabsContent value="analytics" className="mt-0 space-y-4">
                <AnalyticsDashboard />
              </TabsContent>

              {(isAdmin || isCentralKeeper) && (
                <TabsContent value="users" className="mt-0 space-y-4">
                  <UserManagement />
                </TabsContent>
              )}

              {(isAdmin || isCentralKeeper) && (
                <TabsContent value="locations" className="mt-0 space-y-4">
                  <LocationManagement />
                </TabsContent>
              )}
            </div>
          </Tabs>
        </Card>
      </main>

      <AddChemicalDialog open={showAddDialog} onOpenChange={setShowAddDialog} onSuccess={loadDashboardStats} />
    </div>
  )
}
