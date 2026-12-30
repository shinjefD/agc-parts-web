import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import {
  GlassTable,
  GlassTableHead,
  GlassTableRow,
  GlassTableHeader,
  GlassTableBody,
  GlassTableCell,
} from "../components/GlassTable";
import { PageHeader } from "../components/Shell";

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
      <Shell maxWidth="md" padding="md">
        <div className="loading">Loading customers…</div>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell maxWidth="md" padding="md">
        <div className="error">Error: {(error as Error).message}</div>
        <GlassButton variant="secondary" onClick={() => refetch()}>
          Retry
        </GlassButton>
      </Shell>
    );
  }

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Customers"
        actions={
          <GlassButton variant="secondary" onClick={() => refetch()}>
            Refresh
          </GlassButton>
        }
      />

      <GlassCard padding="md">
        <div className="filter-bar">
          <GlassInput
            label="Search"
            placeholder="Customer ID, name, mobile, address, type…"
            value={query}
            onChange={handleSearch}
          />
          <GlassSelect
            label="Type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Types</option>
            <option value="walk-in">Walk-in</option>
            <option value="mechanic">Mechanic</option>
            <option value="reseller">Reseller</option>
          </GlassSelect>
          <label style={{ display: "flex", alignItems: "center", gap: "0.25rem", marginBottom: "0" }}>
            <input
              type="checkbox"
              checked={hideWalkIn}
              onChange={(e) => { setHideWalkIn(e.target.checked); setPage(1); }}
            />
            Hide walk-in
          </label>
        </div>

        <GlassTable caption="Customer list">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Customer ID</GlassTableHeader>
              <GlassTableHeader>Name</GlassTableHeader>
              <GlassTableHeader>Mobile</GlassTableHeader>
              <GlassTableHeader>Address</GlassTableHeader>
              <GlassTableHeader>Type</GlassTableHeader>
              <GlassTableHeader>Date Added</GlassTableHeader>
              {isAdmin && (
                <>
                  <GlassTableHeader>Receipts</GlassTableHeader>
                  <GlassTableHeader>Total Spent</GlassTableHeader>
                  <GlassTableHeader>AR Balance</GlassTableHeader>
                  <GlassTableHeader>Last Purchase</GlassTableHeader>
                </>
              )}
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: CustomerRow) => (
              <GlassTableRow key={row.customerId}>
                <GlassTableCell>{row.customerId}</GlassTableCell>
                <GlassTableCell>{row.name}</GlassTableCell>
                <GlassTableCell>{row.mobile}</GlassTableCell>
                <GlassTableCell>{row.address}</GlassTableCell>
                <GlassTableCell>{row.type}</GlassTableCell>
                <GlassTableCell>{row.dateAdded}</GlassTableCell>
                {isAdmin && (
                  <>
                    <GlassTableCell>{row.receiptCount}</GlassTableCell>
                    <GlassTableCell>
                      {row.totalSpent?.toFixed(2) ?? 0}
                    </GlassTableCell>
                    <GlassTableCell>{row.arBalance?.toFixed(2) ?? 0}</GlassTableCell>
                    <GlassTableCell>{row.lastPurchase ?? "—"}</GlassTableCell>
                  </>
                )}
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} customers</div>
        <div>
          <label>Page size: </label>
          <GlassSelect
            label="Page size"
            value={String(pageSize)}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZES.map((ps) => (
              <option key={ps} value={String(ps)}>
                {ps}
              </option>
            ))}
          </GlassSelect>
        </div>
        <div>
          Page {page} of {pageCount}
          <div className="btn-group">
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Prev
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => setPage(page + 1)}
            >
              Next
            </GlassButton>
          </div>
        </div>
      </div>
    </Shell>
  );
}
