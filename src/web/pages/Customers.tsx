import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../api";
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

interface HistorySale {
  receiptNo: string;
  date: string;
  dateKey: string;
  docType: string;
  docNumber: string;
  dueDate: string;
  terms: string;
  paymentMethod: string;
  status: string;
  discount: number;
  total: number;
  balanceDue: number;
  paymentStatus: string;
  voidedAt: string;
  voidedBy: string;
  voidReason: string;
  units: number;
  items: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

interface HistoryResponse {
  customer: CustomerRow;
  receiptCount: number;
  totalSpent: number;
  receipts: HistorySale[];
}

const PAGE_SIZES = [30, 50];

const SORT_COLUMNS: Array<{ key: string; label: string }> = [
  { key: "customer", label: "Customer" },
  { key: "contact", label: "Mobile" },
  { key: "type", label: "Type" },
];

const ADMIN_SORT_COLUMNS = [
  ...SORT_COLUMNS,
  { key: "receipts", label: "Receipts" },
  { key: "spent", label: "Total Spent" },
  { key: "arBalance", label: "AR Balance" },
  { key: "lastPurchase", label: "Last Purchase" },
];

export default function CustomersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [hideWalkIn, setHideWalkIn] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const allowedSorts = isAdmin
    ? ADMIN_SORT_COLUMNS.map((c) => c.key)
    : SORT_COLUMNS.map((c) => c.key);
  const validSort = allowedSorts.includes(sortBy) ? sortBy : "";

  const params = new URLSearchParams();
  if (query) params.set("query", query);
  if (type !== "all") params.set("type", type);
  if (hideWalkIn) params.set("hideWalkIn", "1");
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  if (validSort) {
    params.set("sortBy", validSort);
    params.set("sortDir", sortDir);
  }

  const queryKey = ["customers", params.toString()];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => apiGet<CustomersResponse>(`/api/customers?${params.toString()}`),
  });

  // Debounced search: only trigger fetch after user stops typing
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
  }, []);

  const handleSort = useCallback((key: string) => {
    if (!allowedSorts.includes(key)) return;
    setSortDir(sortBy === key && sortDir === "asc" ? "desc" : "asc");
    setSortBy(key);
  }, [sortBy, sortDir, allowedSorts]);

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

  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomerError, setNewCustomerError] = useState("");
  const [newCustomerSubmitting, setNewCustomerSubmitting] = useState(false);
  const [ncName, setNcName] = useState("");
  const [ncType, setNcType] = useState<"walk-in" | "mechanic" | "reseller">("walk-in");
  const [ncMobile, setNcMobile] = useState("");
  const [ncAddress, setNcAddress] = useState("");

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<CustomerRow | null>(null);
  const [historyData, setHistoryData] = useState<HistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const handleNewCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewCustomerError("");
    setNewCustomerSubmitting(true);
    try {
      const result = await apiPost<{ ok: boolean; customer: CustomerRow }>(
        "/api/customers",
        {
          clientRequestId: crypto.randomUUID(),
          name: ncName.trim(),
          type: ncType,
          mobile: ncMobile.trim() || undefined,
          address: ncAddress.trim() || undefined,
        },
      );
      if (result.ok) {
        setNewCustomerOpen(false);
        setNcName("");
        setNcMobile("");
        setNcAddress("");
        refetch();
      }
    } catch (err) {
      setNewCustomerError(
        err instanceof Error ? err.message : "Could not create customer.",
      );
    } finally {
      setNewCustomerSubmitting(false);
    }
  };

  const openHistory = async (customer: CustomerRow) => {
    setHistoryCustomer(customer);
    setHistoryData(null);
    setHistoryLoading(true);
    setHistoryOpen(true);
    try {
      const data = await apiGet<HistoryResponse>(
        `/api/customers/${customer.customerId}/history`
      );
      setHistoryData(data);
    } catch {
      // Ignore
    } finally {
      setHistoryLoading(false);
    }
  };

  const money = (v: number) => v.toLocaleString("en-PH", {
    style: "currency",
    currency: "PHP",
  });

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Customers"
        actions={
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <GlassButton variant="secondary" onClick={() => setNewCustomerOpen(true)}>
              New Customer
            </GlassButton>
            <GlassButton variant="secondary" onClick={() => refetch()}>
              Refresh
            </GlassButton>
          </div>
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
              <GlassTableHeader onClick={() => handleSort("customer")} style={{ cursor: "pointer" }}>
                Customer ID{sortBy === "customer" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
              </GlassTableHeader>
              <GlassTableHeader onClick={() => handleSort("customer")} style={{ cursor: "pointer" }}>
                Name{sortBy === "customer" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
              </GlassTableHeader>
              <GlassTableHeader onClick={() => handleSort("contact")} style={{ cursor: "pointer" }}>
                Mobile{sortBy === "contact" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
              </GlassTableHeader>
              <GlassTableHeader>Address</GlassTableHeader>
              <GlassTableHeader onClick={() => handleSort("type")} style={{ cursor: "pointer" }}>
                Type{sortBy === "type" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
              </GlassTableHeader>
              <GlassTableHeader>Date Added</GlassTableHeader>
              {isAdmin && (
                <>
                  <GlassTableHeader onClick={() => handleSort("receipts")} style={{ cursor: "pointer" }}>
                    Receipts{sortBy === "receipts" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                  </GlassTableHeader>
                  <GlassTableHeader onClick={() => handleSort("spent")} style={{ cursor: "pointer" }}>
                    Total Spent{sortBy === "spent" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                  </GlassTableHeader>
                  <GlassTableHeader onClick={() => handleSort("arBalance")} style={{ cursor: "pointer" }}>
                    AR Balance{sortBy === "arBalance" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                  </GlassTableHeader>
                  <GlassTableHeader onClick={() => handleSort("lastPurchase")} style={{ cursor: "pointer" }}>
                    Last Purchase{sortBy === "lastPurchase" ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                  </GlassTableHeader>
                </>
              )}
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: CustomerRow) => (
              <GlassTableRow key={row.customerId}>
                <GlassTableCell>{row.customerId}</GlassTableCell>
                <GlassTableCell>
                  {isAdmin ? (
                    <span style={{ cursor: "pointer", color: "var(--accent)", textDecoration: "underline" }} onClick={() => openHistory(row)}>
                      {row.name}
                    </span>
                  ) : (
                    row.name
                  )}
                </GlassTableCell>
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

      {/* New Customer Dialog */}
      {newCustomerOpen && (
        <div className="dialog-overlay" onClick={() => setNewCustomerOpen(false)}>
          <GlassCard padding="lg" style={{ width: "420px", maxWidth: "90vw" }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 1rem", fontSize: "1.125rem" }}>New Customer</h2>
            {newCustomerError && <div className="error" style={{ marginBottom: "0.75rem" }}>{newCustomerError}</div>}
            <form onSubmit={handleNewCustomerSubmit}>
              <GlassInput
                label="Name (2–100 chars)"
                value={ncName}
                onChange={(e) => setNcName(e.target.value)}
                required
                maxLength={100}
              />
              <GlassSelect
                label="Type"
                value={ncType}
                onChange={(e) => setNcType(e.target.value as "walk-in" | "mechanic" | "reseller")}
              >
                <option value="walk-in">Walk-in</option>
                <option value="mechanic">Mechanic</option>
                <option value="reseller">Reseller</option>
              </GlassSelect>
              <GlassInput
                label="Mobile (optional, 7–30 chars)"
                value={ncMobile}
                onChange={(e) => setNcMobile(e.target.value)}
                placeholder="0912-345-6789"
                maxLength={30}
              />
              <GlassInput
                label="Address (optional, max 200 chars)"
                value={ncAddress}
                onChange={(e) => setNcAddress(e.target.value)}
                maxLength={200}
              />
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", marginTop: "1rem" }}>
                <GlassButton variant="secondary" onClick={() => setNewCustomerOpen(false)} disabled={newCustomerSubmitting}>
                  Cancel
                </GlassButton>
                <button type="submit" disabled={newCustomerSubmitting} style={{ width: "110px" }}>
                  {newCustomerSubmitting ? "Creating…" : "Create Customer"}
                </button>
              </div>
            </form>
          </GlassCard>
        </div>
      )}

      {/* Purchase History Dialog */}
      {historyOpen && historyCustomer && (
        <div className="dialog-overlay" onClick={() => setHistoryOpen(false)}>
          <GlassCard padding="lg" style={{ width: "600px", maxWidth: "95vw" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.125rem" }}>{historyCustomer.name} — Purchase History</h2>
              <GlassButton variant="secondary" size="sm" onClick={() => setHistoryOpen(false)}>Close</GlassButton>
            </div>
            <div style={{ fontSize: "0.875rem", marginBottom: "0.75rem" }}>
              <div><strong>Completed:</strong> {historyData?.receiptCount ?? 0}</div>
              <div><strong>Total Spent:</strong> {historyData ? money(historyData.totalSpent) : "—"}</div>
            </div>
            {historyLoading ? (
              <div className="loading">Loading history…</div>
            ) : (
              <GlassTable caption={`Latest ${historyData?.receipts.length ?? 0} sales (voids marked)`}>
                <GlassTableHead>
                  <GlassTableRow>
                    <GlassTableHeader>Receipt</GlassTableHeader>
                    <GlassTableHeader>Date</GlassTableHeader>
                    <GlassTableHeader>Type</GlassTableHeader>
                    <GlassTableHeader>Terms</GlassTableHeader>
                    <GlassTableHeader>Units</GlassTableHeader>
                    <GlassTableHeader>Total</GlassTableHeader>
                    <GlassTableHeader>Status</GlassTableHeader>
                  </GlassTableRow>
                </GlassTableHead>
                <GlassTableBody>
                  {(historyData?.receipts ?? []).map((r: HistorySale) => (
                    <GlassTableRow key={r.receiptNo}>
                      <GlassTableCell>{r.receiptNo}</GlassTableCell>
                      <GlassTableCell>{r.date}</GlassTableCell>
                      <GlassTableCell>{r.docType}</GlassTableCell>
                      <GlassTableCell>{r.terms}</GlassTableCell>
                      <GlassTableCell>{r.units}</GlassTableCell>
                      <GlassTableCell style={{ color: r.voidedAt ? "var(--danger)" : "inherit" }}>
                        {money(r.total)}{r.voidedAt ? " (VOIDED)" : ""}
                      </GlassTableCell>
                      <GlassTableCell>
                        {r.paymentStatus}{r.voidedAt ? " · Voided by " + r.voidedBy : ""}
                      </GlassTableCell>
                    </GlassTableRow>
                  ))}
                </GlassTableBody>
              </GlassTable>
            )}
          </GlassCard>
        </div>
      )}
    </Shell>
  );
}
