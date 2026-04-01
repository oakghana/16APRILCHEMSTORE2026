// components/transactions-table.tsx
"use client"

import { useEffect, useState, useMemo, useCallback, memo } from "react"
import { createClient } from "@/lib/supabase/client"
import { AdvancedDataTable, type Column } from "@/components/advanced-data-table"
import { notify, domainToasts } from "@/lib/unified-toast-system"
import { exportToCSV } from "@/lib/table-utils"

interface Transaction {
  id: number
  chemical_id: number
  type: string
  quantity: number
  location_id: number
  user_id: number
  created_at: string
  remarks?: string
  to_location_id?: number
  supplier?: string
  supplier_contact?: string
}

const TransactionsTableComponent = memo(function TransactionsTable() {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [chemicalsMap, setChemicalsMap] = useState<Record<number, { name: string; containerType: string; containerTypeId?: number }>>({})
  const [locationsMap, setLocationsMap] = useState<Record<number, string>>({})
  const [usersMap, setUsersMap] = useState<Record<number, string>>({})

  // Load data on mount
  useEffect(() => {
    const loadData = async () => {
      await Promise.all([loadTransactions(), loadLookups()])
    }
    loadData()
  }, [])

  const loadLookups = useCallback(async () => {
    try {
      const supabase = createClient()
      const [chemicalsRes, containerTypesRes, locationsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, container_type_id"),
        supabase.from("container_types").select("id, name"),
        supabase.from("qcc_locations").select("id, name"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      const chemicals = chemicalsRes.data || []
      const containerTypes = containerTypesRes.data || []
      const locations = locationsRes.data || []
      const users = usersRes.data || []

      const containerTypeMap = Object.fromEntries(
        containerTypes.map((ct) => [ct.id, ct.name])
      )

      setChemicalsMap(
        Object.fromEntries(
          chemicals.map((c) => [
            c.id,
            {
              name: c.name,
              containerType: containerTypeMap[c.container_type_id] || "",
              containerTypeId: c.container_type_id,
            },
          ])
        )
      )
      setLocationsMap(Object.fromEntries(locations.map((l) => [l.id, l.name])))
      setUsersMap(Object.fromEntries(users.map((u) => [u.id, u.full_name])))
    } catch (error) {
      console.error("Failed to load lookups:", error)
      notify.error("Failed to load reference data")
    }
  }, [])

  const loadTransactions = useCallback(async () => {
    setLoading(true)
    try {
      const supabase = createClient()

      const [{ data: receipts }, { data: issuances }] = await Promise.all([
        supabase
          .from("chemical_receipts")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("chemical_issuances")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),
      ])

      const receiptTx = (receipts || []).map((r) => ({
        id: r.id,
        chemical_id: r.chemical_id,
        type: "Receipt",
        quantity: r.number_of_units,
        location_id: r.location_id,
        user_id: r.received_by,
        created_at: r.created_at,
        remarks: r.notes || "",
        to_location_id: r.location_id,
        supplier: r.supplier || "",
        supplier_contact: r.supplier_contact || "",
      }))

      const issuanceTx = (issuances || []).map((i) => ({
        id: i.id,
        chemical_id: i.chemical_id,
        type: "Issuance",
        quantity: i.number_of_units,
        location_id: i.from_location_id,
        user_id: i.issued_to,
        created_at: i.created_at,
        remarks: i.notes || "",
        to_location_id: i.to_location_id,
      }))

      const allTx = [...receiptTx, ...issuanceTx].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )

      setTransactions(allTx)
    } catch (error) {
      console.error("Failed to load transactions:", error)
      notify.error("Failed to load transactions")
      setTransactions([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Format date for display
  const formatDate = useCallback((dateStr: string) => {
    return new Date(dateStr).toLocaleString()
  }, [])

  // Define table columns with memoization
  const columns: Column<Transaction>[] = useMemo(
    () => [
      {
        key: "created_at",
        label: "Date",
        sortable: true,
        filterable: true,
        type: "date",
        render: (value) => formatDate(value),
        width: "w-32",
      },
      {
        key: "type",
        label: "Type",
        sortable: true,
        filterable: true,
        type: "string",
        render: (value) => (
          <span
            className={`px-2 py-1 rounded text-xs font-medium ${
              value === "Receipt"
                ? "bg-green-100 text-green-800"
                : "bg-red-100 text-red-800"
            }`}
          >
            {value}
          </span>
        ),
      },
      {
        key: "chemical_id",
        label: "Chemical",
        sortable: true,
        filterable: true,
        render: (value) =>
          chemicalsMap[value]?.name || `ID: ${value}`,
      },
      {
        key: "quantity",
        label: "Quantity",
        sortable: true,
        type: "number",
        render: (value) => <span className="text-right">{value}</span>,
      },
      {
        key: "location_id",
        label: "Location",
        sortable: true,
        filterable: true,
        render: (value) => locationsMap[value] || `ID: ${value}`,
      },
      {
        key: "user_id",
        label: "User",
        sortable: true,
        render: (value) => usersMap[value] || `ID: ${value}`,
      },
      {
        key: "remarks",
        label: "Remarks",
        render: (value) => (
          <span className="text-sm text-gray-600 truncate max-w-xs">
            {value || "-"}
          </span>
        ),
      },
    ],
    [chemicalsMap, locationsMap, usersMap, formatDate]
  )

  const handleExport = useCallback(() => {
    try {
      const tableColumns = columns.filter(c => c.key !== "remarks").map(c => ({
        key: c.key,
        label: c.label,
      }))
      exportToCSV(transactions, tableColumns as any, "transactions.csv")
      notify.success("Transactions exported successfully")
    } catch (error) {
      notify.error("Failed to export transactions")
    }
  }, [transactions, columns])

  return (
    <AdvancedDataTable
      columns={columns}
      data={transactions}
      title="Transaction History"
      description="View all chemical receipts and issuances"
      loading={loading}
      searchable
      searchFields={["chemical_id", "type", "location_id"]}
      sortBy="created_at"
      sortOrder="desc"
      pageSize={20}
      pageSizeOptions={[10, 20, 50, 100]}
      striped
      hover
      onExport={handleExport}
    />
  )
})

export const TransactionsTable = TransactionsTableComponent

