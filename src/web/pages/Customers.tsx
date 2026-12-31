import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../api";
import { useAuth } from "../auth";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import { GlassBadge } from "../components/GlassBadge";
import { GlassCheckbox } from "../components/GlassCheckbox";
import { GlassDialog } from "../components/GlassDialog";
import { Pagination } from "../components/Pagination";
import { SkeletonTable } from "../components/Skeleton";
import { useToast } from "../components/Toast";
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

function sortIndicator(active: boolean, dir: "asc" | "desc") {
  if (!active) return null;
  return (
    <span className="sort-indicator" aria-hidden="true">
      {dir === "asc" ? "▲" : "▼"}
    </span>
  );
}

export default function CustomersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [hideWalkIn, setHideWalkIn] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomerError, setNewCustomerError] = useState("");
  const [newCustomerSubmitting, setNewCustomerSubmitting] = useState(false);
  const [ncName, setNcName] = useState("");
  const [ncType, setNcType] = useState<"walk-in" | "mechanic" | "reseller">(
    "walk-in",
  );
  const [ncMobile, setNcMobile] = useState("");
  const [ncAddress, setNcAddress] = useState("");

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<CustomerRow | null>(
    null,
  );
  const [historyData, setHistoryData] = useState<HistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showLoading, setShowLoading] = useState(false);
  const loadingStartRef = useRef<number | null>(null);
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Minimum perceptible loading time so the refresh animation is
  // visible to human eyes even when the API responds instantly.
  const MIN_REFRESH_MS = 1000;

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

  const { data, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      apiGet<CustomersResponse>(`/api/customers?${params.toString()}`),
  });

  // Combined loading state: initial load, filter change, or manual refresh.
  const isDataLoading = isFetching || showLoading;

  // Guarantee the loading skeleton is visible for at least MIN_REFRESH_MS.
  useEffect(() => {
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }

    if (isDataLoading) {
      loadingStartRef.current = Date.now();
      loadingTimerRef.current = setTimeout(() => setShowLoading(true), 150);
    } else {
      if (loadingStartRef.current) {
        const elapsed = Date.now() - loadingStartRef.current;
        const remaining = Math.max(0, MIN_REFRESH_MS - elapsed);
        loadingTimerRef.current = setTimeout(() => {
          setShowLoading(false);
          loadingStartRef.current = null;
        }, remaining);
      } else {
        setShowLoading(false);
      }
    }
  }, [isDataLoading]);

  // Debounced search: only reset to page 1 after the user stops typing.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSearch = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(e.target.value);
    },
    [],
  );

  const handleSort = useCallback(
    (key: string) => {
      if (!allowedSorts.includes(key)) return;
      setSortDir(sortBy === key && sortDir === "asc" ? "desc" : "asc");
      setSortBy(key);
    },
    [allowedSorts, sortBy, sortDir],
  );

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
        toast.success("Customer added.", "Customer created");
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
        `/api/customers/${customer.customerId}/history`,
      );
      setHistoryData(data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load history.",
        "Purchase history",
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const money = (v: number) =>
    v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

  if (isDataLoading) {
    return (
      <Shell maxWidth="xl" padding="md">
        <PageHeader title="Customers" />
        <GlassCard padding="md">
          <span className="sr-only">Loading customers…</span>
          <SkeletonTable rows={7} columns={6} />
        </GlassCard>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell maxWidth="xl" padding="md">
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
        subtitle={`${total} customers`}
        actions={
          <>
            <GlassButton
              variant="primary"
              icon="plus"
              onClick={() => setNewCustomerOpen(true)}
            >
              New Customer
            </GlassButton>
            <GlassButton
              variant="secondary"
              icon="refresh"
              onClick={() => refetch()}
              disabled={isDataLoading}
            >
              Refresh
            </GlassButton>
          </>
        }
      />

      <GlassCard padding="md">
        <div className="filter-bar">
          <GlassInput
            label="Search"
            placeholder="Customer ID, name, mobile, address, type…"
            value={query}
            onChange={handleSearch}
            startIcon="search"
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
          <GlassCheckbox
            label="Hide walk-in"
            checked={hideWalkIn}
            onChange={(e) => {
              setHideWalkIn(e.target.checked);
              setPage(1);
            }}
          />
        </div>

        <GlassTable caption="Customer list">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader
                onClick={() => handleSort("customer")}
                className="sortable"
              >
                Customer ID{sortIndicator(sortBy === "customer", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                onClick={() => handleSort("customer")}
                className="sortable"
              >
                Name{sortIndicator(sortBy === "customer", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader
                onClick={() => handleSort("contact")}
                className="sortable"
              >
                Mobile{sortIndicator(sortBy === "contact", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader>Address</GlassTableHeader>
              <GlassTableHeader
                onClick={() => handleSort("type")}
                className="sortable"
              >
                Type{sortIndicator(sortBy === "type", sortDir)}
              </GlassTableHeader>
              <GlassTableHeader>Date Added</GlassTableHeader>
              {isAdmin && (
                <>
                  <GlassTableHeader
                    numeric
                    onClick={() => handleSort("receipts")}
                    className="sortable"
                  >
                    Receipts{sortIndicator(sortBy === "receipts", sortDir)}
                  </GlassTableHeader>
                  <GlassTableHeader
                    numeric
                    onClick={() => handleSort("spent")}
                    className="sortable"
                  >
                    Total Spent{sortIndicator(sortBy === "spent", sortDir)}
                  </GlassTableHeader>
                  <GlassTableHeader
                    numeric
                    onClick={() => handleSort("arBalance")}
                    className="sortable"
                  >
                    AR Balance{sortIndicator(sortBy === "arBalance", sortDir)}
                  </GlassTableHeader>
                  <GlassTableHeader
                    onClick={() => handleSort("lastPurchase")}
                    className="sortable"
                  >
                    Last Purchase
                    {sortIndicator(sortBy === "lastPurchase", sortDir)}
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
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => openHistory(row)}
                    >
                      {row.name}
                    </button>
                  ) : (
                    row.name
                  )}
                </GlassTableCell>
                <GlassTableCell>{row.mobile}</GlassTableCell>
                <GlassTableCell>{row.address}</GlassTableCell>
                <GlassTableCell>
                  <GlassBadge tone="neutral" plain>
                    {row.type}
                  </GlassBadge>
                </GlassTableCell>
                <GlassTableCell>{row.dateAdded}</GlassTableCell>
                {isAdmin && (
                  <>
                    <GlassTableCell numeric>{row.receiptCount}</GlassTableCell>
                    <GlassTableCell numeric>
                      {row.totalSpent?.toFixed(2) ?? "0.00"}
                    </GlassTableCell>
                    <GlassTableCell numeric>
                      {row.arBalance?.toFixed(2) ?? "0.00"}
                    </GlassTableCell>
                    <GlassTableCell>{row.lastPurchase ?? "—"}</GlassTableCell>
                  </>
                )}
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
        {rows.length === 0 && <div className="empty">No customers found.</div>}
      </GlassCard>

      <Pagination
        page={page}
        pageCount={pageCount}
        total={total}
        shown={rows.length}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        itemLabel="customers"
      />

      {newCustomerOpen && (
        <GlassDialog
          title="New Customer"
          subtitle="Walk-in is permanent and used for anonymous counter sales."
          icon="users"
          size="md"
          onClose={() => setNewCustomerOpen(false)}
          closeLabel="Close new customer dialog"
        >
          {newCustomerError && (
            <div className="dialog-callout" role="alert">
              {newCustomerError}
            </div>
          )}
          <form
            onSubmit={handleNewCustomerSubmit}
            className="dialog-form-stack"
          >
            <GlassInput
              label="Name (2–100 chars)"
              value={ncName}
              onChange={(e) => setNcName(e.target.value)}
              required
              minLength={2}
              maxLength={100}
              error={
                newCustomerError && ncName.trim().length < 2
                  ? "Name must be 2 to 100 characters."
                  : undefined
              }
            />
            <div className="field-row field-row--2">
              <GlassSelect
                label="Type"
                value={ncType}
                onChange={(e) =>
                  setNcType(
                    e.target.value as "walk-in" | "mechanic" | "reseller",
                  )
                }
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
            </div>
            <GlassInput
              label="Address (optional, max 200 chars)"
              value={ncAddress}
              onChange={(e) => setNcAddress(e.target.value)}
              maxLength={200}
            />
            <div className="dialog-actions">
              <GlassButton
                variant="secondary"
                onClick={() => setNewCustomerOpen(false)}
                disabled={newCustomerSubmitting}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                icon="plus"
                isLoading={newCustomerSubmitting}
              >
                {newCustomerSubmitting ? "Creating…" : "Create Customer"}
              </GlassButton>
            </div>
          </form>
        </GlassDialog>
      )}

      {historyOpen && historyCustomer && (
        <GlassDialog
          title={`${historyCustomer.name} — Purchase History`}
          subtitle={`${historyCustomer.customerId} · latest 100 sales, voids marked`}
          icon="receipt"
          size="xl"
          onClose={() => setHistoryOpen(false)}
          closeLabel="Close purchase history"
        >
          <div className="dialog-summary">
            <div className="dialog-summary__item">
              <div className="dialog-summary__label">Completed</div>
              <div className="dialog-summary__value">
                {historyData?.receiptCount ?? 0}
              </div>
            </div>
            <div className="dialog-summary__item">
              <div className="dialog-summary__label">Total Spent</div>
              <div className="dialog-summary__value">
                {historyData ? money(historyData.totalSpent) : "—"}
              </div>
            </div>
            <div className="dialog-summary__item">
              <div className="dialog-summary__label">Type</div>
              <div className="dialog-summary__value">
                {historyCustomer.type}
              </div>
            </div>
            <div className="dialog-summary__item">
              <div className="dialog-summary__label">Mobile</div>
              <div className="dialog-summary__value">
                {historyCustomer.mobile}
              </div>
            </div>
          </div>

          {historyLoading ? (
            <div className="empty">Loading history…</div>
          ) : (
            <GlassTable
              caption={`Latest ${historyData?.receipts.length ?? 0} sales (voids marked)`}
            >
              <GlassTableHead>
                <GlassTableRow>
                  <GlassTableHeader>Receipt</GlassTableHeader>
                  <GlassTableHeader>Date</GlassTableHeader>
                  <GlassTableHeader>Type</GlassTableHeader>
                  <GlassTableHeader>Terms</GlassTableHeader>
                  <GlassTableHeader numeric>Units</GlassTableHeader>
                  <GlassTableHeader numeric>Total</GlassTableHeader>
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
                    <GlassTableCell numeric>{r.units}</GlassTableCell>
                    <GlassTableCell numeric>
                      {r.voidedAt ? (
                        <span className="void-cell">
                          {money(r.total)} (VOIDED)
                        </span>
                      ) : (
                        money(r.total)
                      )}
                    </GlassTableCell>
                    <GlassTableCell>
                      {r.voidedAt ? (
                        <span>
                          <GlassBadge tone="danger">
                            Voided
                          </GlassBadge>{" "}
                          <span className="muted">
                            by {r.voidedBy}
                          </span>
                        </span>
                      ) : (
                        <GlassBadge
                          tone={
                            r.paymentStatus === "Paid" ? "success" : "warning"
                          }
                        >
                          {r.paymentStatus}
                        </GlassBadge>
                      )}
                    </GlassTableCell>
                  </GlassTableRow>
                ))}
              </GlassTableBody>
            </GlassTable>
          )}
        </GlassDialog>
      )}
    </Shell>
  );
}
