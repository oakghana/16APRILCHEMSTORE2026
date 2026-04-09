"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Shield, Users, Building2, MapPin, Database, ClipboardList, Globe, Workflow, Layers, Package } from "lucide-react"
import { RoleManagement } from "@/components/role-management"
import { UserManagement } from "@/components/user-management"
import { SupplierManagement } from "@/components/supplier-management"
import { DepartmentManagement } from "@/components/department-management"
import { RegionManagement } from "@/components/region-management"
import { ZoneManagement } from "@/components/zone-management"
import { LocationManagement } from "@/components/location-management"
import { DatabaseBackup } from "@/components/database-backup"
import { AuditTrailViewer } from "@/components/audit-trail-viewer"
import { AdminInventoryCenter } from "@/components/admin-inventory-center"

export function AdminModulesDashboard() {
  const [activeTab, setActiveTab] = useState("roles")
  const [supplierSearch, setSupplierSearch] = useState("")

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg sm:text-xl">Admin Control Center</CardTitle>
          <CardDescription>
            Manage roles, users, master data, backup, and audit logs from one place.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <TabsList className="w-full h-auto p-1 flex gap-1 overflow-x-auto whitespace-nowrap justify-start">
              <TabsTrigger value="roles" className="shrink-0"><Shield className="h-4 w-4 mr-1" />Roles</TabsTrigger>
              <TabsTrigger value="users" className="shrink-0"><Users className="h-4 w-4 mr-1" />Users</TabsTrigger>
              <TabsTrigger value="suppliers" className="shrink-0"><Building2 className="h-4 w-4 mr-1" />Suppliers</TabsTrigger>
              <TabsTrigger value="departments" className="shrink-0"><Workflow className="h-4 w-4 mr-1" />Departments</TabsTrigger>
              <TabsTrigger value="regions" className="shrink-0"><Globe className="h-4 w-4 mr-1" />Regions</TabsTrigger>
              <TabsTrigger value="zones" className="shrink-0"><Layers className="h-4 w-4 mr-1" />Zones</TabsTrigger>
              <TabsTrigger value="locations" className="shrink-0"><MapPin className="h-4 w-4 mr-1" />Locations</TabsTrigger>
              <TabsTrigger value="inventory" className="shrink-0"><Package className="h-4 w-4 mr-1" />Inventory</TabsTrigger>
              <TabsTrigger value="backup" className="shrink-0"><Database className="h-4 w-4 mr-1" />Backup</TabsTrigger>
              <TabsTrigger value="audit" className="shrink-0"><ClipboardList className="h-4 w-4 mr-1" />Audit</TabsTrigger>
            </TabsList>

            <TabsContent value="roles" className="space-y-4">
              <RoleManagement />
            </TabsContent>

            <TabsContent value="users" className="space-y-4">
              <UserManagement />
            </TabsContent>

            <TabsContent value="suppliers" className="space-y-4">
              <SupplierManagement searchTerm={supplierSearch} />
            </TabsContent>

            <TabsContent value="departments" className="space-y-4">
              <DepartmentManagement />
            </TabsContent>

            <TabsContent value="regions" className="space-y-4">
              <RegionManagement />
            </TabsContent>

            <TabsContent value="zones" className="space-y-4">
              <ZoneManagement />
            </TabsContent>

            <TabsContent value="locations" className="space-y-4">
              <LocationManagement />
            </TabsContent>

            <TabsContent value="inventory" className="space-y-4">
              <AdminInventoryCenter />
            </TabsContent>

            <TabsContent value="backup" className="space-y-4">
              <DatabaseBackup />
            </TabsContent>

            <TabsContent value="audit" className="space-y-4">
              <AuditTrailViewer />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}