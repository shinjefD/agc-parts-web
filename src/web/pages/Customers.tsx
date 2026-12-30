import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";

interface CustomerRow {
  customerId: string;
  name: string;
  mobile: string;
  address: string;
  type: string;
  dateAdded: string;
  receiptCount?: number;
  totalSpent?: number;
  arBalance?: number;
  lastPurchase?: string;
}

interface CustomersResponse {
  rows: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

const PAGE_SIZES = [30, 50];

export default function CustomersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [hideWalkIn, setHideWalkIn] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);

  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (type !== "all") params.set("type", type);
  if (hideWalkIn) params.set("hideWalkIn", "1");
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));

  const queryKey = ["customers", params.toString()];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => apiGet<CustomersResponse>(`/api/customers?${params.toString()}`),
  });

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setPage(1);
  }, []);

  if (isLoading) {
    return (
      <div className="shell">
        <div className="loading">Loading customers…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="shell">
        <div className="error">Error: {(error as Error).message}</div>
        <button onClick={() => refetch()}>Retry</button>
      </div>
    );
  }

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <div className="shell">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1>Customers</h1>
        <button className="secondary" onClick={() => refetch()}>Refresh</button>
      </div>

      <div className="filter-bar">
        <input
          type="text"
          placeholder="Search customer ID, name, mobile, address, type…"
          value={query}
          onChange={handleSearch}
        />
        <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          <option value="all">All Types</option>
          <option value="walk-in">Walk-in</option>
          <option value="mechanic">Mechanic</option>
          <option value="reseller">Reseller</option>
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
          <input
            type="checkbox"
            checked={hideWalkIn}
            onChange={(e) => { setHideWalkIn(e.target.checked); setPage(1); }}
          />
          Hide walk-in
        </label>
      </div>

      <table>
        <thead>
          <tr>
            <th>Customer ID</th>
            <th>Name</th>
            <th>Mobile</th>
            <th>Address</th>
            <th>Type</th>
            <th>Date Added</th>
            {isAdmin && (
              <>
                <th>Receipts</th>
                <th>Total Spent</th>
                <th>AR Balance</th>
                <th>Last Purchase</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row: CustomerRow) => (
            <tr key={row.customerId}>
              <td>{row.customerId}</td>
              <td>{row.name}</td>
              <td>{row.mobile}</td>
              <td>{row.address}</td>
              <td>{row.type}</td>
              <td>{row.dateAdded}</td>
              {isAdmin && (
                <>
                  <td>{row.receiptCount}</td>
                  <td>{row.totalSpent?.toFixed(2) ?? 0}</td>
                  <td>{row.arBalance?.toFixed(2) ?? 0}</td>
                  <td>{row.lastPurchase ?? "—"}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} customers</div>
        <div>
          <label>Page size: </label>
          <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
            {PAGE_SIZES.map((ps) => (
              <option key={ps} value={ps}>{ps}</option>
            ))}
          </select>
        </div>
        <div>
          Page {page} of {pageCount}
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </button>
          <button
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
