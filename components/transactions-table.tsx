// components/transactions-table.tsx
"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"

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

export function TransactionsTable() {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [chemicalsMap, setChemicalsMap] = useState<{ [id: number]: { name: string, containerType: string, containerTypeId?: number } }>({})
  const [locationsMap, setLocationsMap] = useState<{ [id: number]: string }>({})
  const [usersMap, setUsersMap] = useState<{ [id: number]: string }>({})
  const [page, setPage] = useState(1)
  const rowsPerPage = 20

  // Filter states
  const [typeFilter, setTypeFilter] = useState("all")
  const [chemicalFilter, setChemicalFilter] = useState("all")
  const [locationFilter, setLocationFilter] = useState("all")
  const [userFilter, setUserFilter] = useState("all")

  useEffect(() => {
    loadTransactions();
    loadLookups();
  }, []);

  const loadLookups = async () => {
    const supabase = createClient();
    const [chemicalsRes, containerTypesRes, locationsRes, usersRes] = await Promise.all([
      supabase.from("chemicals").select("id, name, container_type_id"),
      supabase.from("container_types").select("id, name"),
      supabase.from("qcc_locations").select("id, name"),
      supabase.from("qcc_users").select("id, full_name"),
    ]);
    const chemicals = chemicalsRes.data || [];
    const containerTypes = containerTypesRes.data || [];
    const locations = locationsRes.data || [];
    const users = usersRes.data || [];
    const containerTypeMap = Object.fromEntries(containerTypes.map((ct) => [ct.id, ct.name]));
    setChemicalsMap(
      Object.fromEntries(
        chemicals.map((c) => [
          c.id,
          {
            name: c.name,
            containerType: containerTypeMap[c.container_type_id] || "",
            containerTypeId: c.container_type_id
          },
        ])
      )
    );
    setLocationsMap(Object.fromEntries(locations.map((l) => [l.id, l.name])));
    setUsersMap(Object.fromEntries(users.map((u) => [u.id, u.full_name])));
  };

  const loadTransactions = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      // Fetch chemical receipts
      const { data: receipts, error: receiptsError } = await supabase
        .from("chemical_receipts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      // Fetch chemical issuance
      const { data: issuances, error: issuancesError } = await supabase
        .from("chemical_issuances")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (receiptsError || issuancesError) throw receiptsError || issuancesError;

      // Normalize and merge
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
      }));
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
      }));
      // Combine and sort by date desc
      const allTx = [...receiptTx, ...issuanceTx].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setTransactions(allTx);
    } catch (error) {
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="shadow-sm border-gray-200">
      <CardHeader>
        <CardTitle>Transactions</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-muted-foreground py-8 text-center">Loading transactions...</div>
        ) : transactions.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center">No transactions found.</div>
        ) : (
          <>
            {/* Filters */}
            <div className="flex flex-wrap gap-2 mb-4">
              <select
                className="border rounded px-2 py-1"
                value={typeFilter}
                onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Types</option>
                <option value="Receipt">Receipt</option>
                <option value="Issuance">Issuance</option>
              </select>
              <select
                className="border rounded px-2 py-1"
                value={chemicalFilter}
                onChange={e => { setChemicalFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Chemicals</option>
                {Object.entries(chemicalsMap).map(([id, chem]) => (
                  <option key={id} value={id}>{chem.name}</option>
                ))}
              </select>
              <select
                className="border rounded px-2 py-1"
                value={locationFilter}
                onChange={e => { setLocationFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Locations</option>
                {Object.entries(locationsMap).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
              <select
                className="border rounded px-2 py-1"
                value={userFilter}
                onChange={e => { setUserFilter(e.target.value); setPage(1); }}
              >
                <option value="all">All Users</option>
                {Object.entries(usersMap).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
              <button
                onClick={() => {
                  setTypeFilter("all");
                  setChemicalFilter("all");
                  setLocationFilter("all");
                  setUserFilter("all");
                  setPage(1);
                }}
                className="px-2 py-1 border rounded bg-muted"
              >
                Clear Filters
              </button>
            </div>
            <div className="flex justify-end mb-2">
              <button
                onClick={() => {
                  const csvRows = [
                    ["Chemical", "Type", "Quantity", "Location", "User", "Date", "Remarks"],
                    ...transactions.map((tx) => [
                      chemicalsMap[tx.chemical_id]?.name || tx.chemical_id,
                      tx.type,
                      tx.quantity,
                      locationsMap[tx.location_id] || tx.location_id,
                      usersMap[tx.user_id] || tx.user_id,
                      new Date(tx.created_at).toLocaleString(),
                      tx.remarks || "",
                    ]),
                  ];
                  const csvContent = csvRows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
                  const blob = new Blob([csvContent], { type: "text/csv" });
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "transactions.csv";
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  window.URL.revokeObjectURL(url);
                }}
                className="px-4 py-2 bg-primary text-white rounded hover:bg-primary/90"
              >
                Export to Excel
              </button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Chemical</TableHead>
                  <TableHead>Container Type</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>User Location</TableHead>
                  <TableHead>Previous Stock</TableHead>
                  <TableHead>Current Stock</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  // Apply filters
                  let filteredTx = transactions;
                  if (typeFilter !== "all") filteredTx = filteredTx.filter(tx => tx.type === typeFilter);
                  if (chemicalFilter !== "all") filteredTx = filteredTx.filter(tx => String(tx.chemical_id) === chemicalFilter);
                  if (locationFilter !== "all") filteredTx = filteredTx.filter(tx => String(tx.location_id) === locationFilter);
                  if (userFilter !== "all") filteredTx = filteredTx.filter(tx => String(tx.user_id) === userFilter);

                  // Pagination logic
                  const startIdx = (page - 1) * rowsPerPage;
                  const endIdx = startIdx + rowsPerPage;
                  const pagedTx = filteredTx.slice(startIdx, endIdx);

                  // Calculate previous stock for each transaction
                  const stockMap: { [key: string]: number } = {};
                  // Sort by created_at ascending for correct running balance
                  const sortedTx = [...transactions].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                  const prevStocks: number[] = [];
                  sortedTx.forEach((tx) => {
                    const key = `${tx.chemical_id}_${tx.location_id}`;
                    prevStocks.push(stockMap[key] ?? 0);
                    if (tx.type === "Receipt") {
                      stockMap[key] = (stockMap[key] ?? 0) + tx.quantity;
                    } else if (tx.type === "Issuance") {
                      stockMap[key] = (stockMap[key] ?? 0) - tx.quantity;
                    }
                  });
                  // Now render in original (descending) order, but only for pagedTx
                  return pagedTx.map((tx, idx) => {
                    // Find the index in the sorted array to get prev stock
                    const sortedIdx = sortedTx.findIndex(
                      (t) =>
                        t.id === tx.id &&
                        t.type === tx.type &&
                        t.created_at === tx.created_at
                    );
                    const prevStock = prevStocks[sortedIdx] ?? 0;
                    // Show to_location as user location
                    const userLoc =
                      typeof tx.to_location_id === "number" && locationsMap[tx.to_location_id]
                        ? locationsMap[tx.to_location_id]
                        : "";
                    const rowClass =
                      tx.type === "Issuance"
                        ? "bg-red-100"
                        : tx.type === "Receipt"
                        ? "bg-green-100"
                        : "";
                    return (
                      <TableRow key={tx.id + "-" + tx.type + "-" + tx.created_at + "-" + idx} className={rowClass}>
                        <TableCell>
                          {chemicalsMap[tx.chemical_id]?.name
                            ? chemicalsMap[tx.chemical_id].name
                            : `ID: ${tx.chemical_id}`}
                        </TableCell>
                        <TableCell>
                          {chemicalsMap[tx.chemical_id]?.containerType
                            ? chemicalsMap[tx.chemical_id].containerType
                            : chemicalsMap[tx.chemical_id]?.containerTypeId
                            ? `Type ID: ${chemicalsMap[tx.chemical_id].containerTypeId}`
                            : "N/A"}
                        </TableCell>
                        <TableCell>{tx.type}</TableCell>
                        <TableCell>{tx.quantity}</TableCell>
                        <TableCell>{locationsMap[tx.location_id] || tx.location_id}</TableCell>
                        <TableCell>{usersMap[tx.user_id] || tx.user_id}</TableCell>
                        <TableCell>{userLoc}</TableCell>
                        <TableCell>{prevStock}</TableCell>
                        <TableCell>
                          {tx.type === "Receipt"
                            ? prevStock + tx.quantity
                            : tx.type === "Issuance"
                            ? prevStock - tx.quantity
                            : prevStock}
                        </TableCell>
                        <TableCell>{new Date(tx.created_at).toLocaleString()}</TableCell>
                        <TableCell>{tx.remarks || ""}</TableCell>
                      </TableRow>
                    );
                  });
                })()}
              </TableBody>
            </Table>
            {/* Pagination Controls */}
            <div className="flex justify-center items-center gap-2 mt-4">
              <button
                className="px-3 py-1 rounded border bg-muted"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                Prev
              </button>
              <span>
                Page {page} of {Math.ceil(
                  (typeFilter !== "all" || chemicalFilter !== "all" || locationFilter !== "all" || userFilter !== "all"
                    ? transactions.filter(tx =>
                        (typeFilter === "all" || tx.type === typeFilter) &&
                        (chemicalFilter === "all" || String(tx.chemical_id) === chemicalFilter) &&
                        (locationFilter === "all" || String(tx.location_id) === locationFilter) &&
                        (userFilter === "all" || String(tx.user_id) === userFilter)
                      ).length
                    : transactions.length
                  ) / rowsPerPage
                )}
              </span>
              <button
                className="px-3 py-1 rounded border bg-muted"
                onClick={() => setPage((p) => Math.min(
                  Math.ceil(
                    (typeFilter !== "all" || chemicalFilter !== "all" || locationFilter !== "all" || userFilter !== "all"
                      ? transactions.filter(tx =>
                          (typeFilter === "all" || tx.type === typeFilter) &&
                          (chemicalFilter === "all" || String(tx.chemical_id) === chemicalFilter) &&
                          (locationFilter === "all" || String(tx.location_id) === locationFilter) &&
                          (userFilter === "all" || String(tx.user_id) === userFilter)
                        ).length
                      : transactions.length
                    ) / rowsPerPage
                  ), p + 1))}
                disabled={
                  page === Math.ceil(
                    (typeFilter !== "all" || chemicalFilter !== "all" || locationFilter !== "all" || userFilter !== "all"
                      ? transactions.filter(tx =>
                          (typeFilter === "all" || tx.type === typeFilter) &&
                          (chemicalFilter === "all" || String(tx.chemical_id) === chemicalFilter) &&
                          (locationFilter === "all" || String(tx.location_id) === locationFilter) &&
                          (userFilter === "all" || String(tx.user_id) === userFilter)
                        ).length
                      : transactions.length
                    ) / rowsPerPage
                  )
                }
              >
                Next
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
