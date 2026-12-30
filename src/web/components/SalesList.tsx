import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassInput } from "../components/GlassInput";
import { GlassSelect } from "../components/GlassSelect";
import { GlassButton } from "../components/GlassButton";
import { useAuth } from "../auth";
import {
  GlassTable,
  GlassTableHead,
  GlassTableRow,
  GlassTableHeader,
  GlassTableBody,
  GlassTableCell,
} from "../components/GlassTable";
import { PageHeader } from "../components/Shell";

interface SaleRow {
  receiptNo: string;
  date: string;
  dateKey: string;
  userName: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerType: string;
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
  status: string;
  docType: string;
  docNumber: string;
  docDate: string;
  docDateKey: string;
  dueDate: string;
  dueDateKey: string;
  terms: string;
  taxMode: string;
  taxAmount: number;
  discountType: string;
  balanceDue: number;
  paymentStatus: string;
  voidedAt: string;
  voidedBy: string;
  voidReason: string;
  units: number;
  itemCount: number;
}

interface SaleItem {
  sku: string;
  name: string;
  description: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  taxCode: string;
  taxAmount: number;
}

interface SaleDetail {
  receiptNo: string;
  userName: string;
  date: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerType: string;
  subtotal: number;
  discount: number;
  discountType: string;
  discountValue: number;
  total: number;
  status: string;
  docType: string;
  docNumber: string;
  docDate: string;
  dueDate: string;
  terms: string;
  taxMode: string;
  taxAmount: number;
  balanceDue: number;
  paymentStatus: string;
  paymentMethod: string;
  voidedAt: string;
  voidedBy: string;
  voidReason: string;
  items: SaleItem[];
}

interface SalesResponse {
  rows: SaleRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  summary: {
    totalCount: number;
    openCount: number;
    overdueCount: number;
    paidCount: number;
    voidedCount: number;
    balanceDueTotal: number;
    netTotal: number;
    voidedTotal: number;
  };
}

const PAGE_SIZES = [30, 50];

interface SaleDetailDialogProps {
  sale: SaleDetail;
  isAdmin: boolean;
  isLoading: boolean;
  onClose: () => void;
  onPrint: () => void;
}

function SaleDetailDialog({
  sale,
  isAdmin,
  isLoading,
  onClose,
  onPrint,
}: SaleDetailDialogProps) {
  const money = (v: number) =>
    v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(15, 23, 42, 0.6)",
          backdropFilter: "blur(4px)",
        }}
        onClick={onClose}
      />
      <div
        style={{
          background: "#fff",
          borderRadius: "0.75rem",
          padding: "1.5rem",
          width: "min(92vw, 48rem)",
          maxHeight: "90vh",
          overflowY: "auto",
          border: "1px solid rgba(15, 23, 42, 0.1)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "600" }}>
            {sale.docType} — {sale.receiptNo}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.5rem", lineHeight: "1", cursor: "pointer" }}>
            ×
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Document No.</div>
            <div style={{ fontWeight: "500" }}>{sale.docNumber}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Doc Date</div>
            <div>{sale.docDate}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Due Date</div>
            <div>{sale.dueDate || "—"}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Terms</div>
            <div>{sale.terms}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Tax Mode</div>
            <div>{sale.taxMode}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Payment Method</div>
            <div>{sale.paymentMethod || "—"}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Customer</div>
            <div>{sale.customerName} ({sale.customerId})</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Total</div>
            <div style={{ fontWeight: "600" }}>{money(sale.total)}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Balance Due</div>
            <div style={{ fontWeight: "600" }}>{money(sale.balanceDue)}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Status</div>
            <div>{sale.status}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Payment</div>
            <div>{sale.paymentStatus}</div>
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#64748b" }}>Serving User</div>
            <div>{sale.userName}</div>
          </div>
        </div>

        {sale.voidReason && (
          <div style={{ padding: "0.75rem", background: "#fef2f2", borderRadius: "0.5rem", fontSize: "0.875rem", color: "#991b1b", marginBottom: "1rem" }}>
            <strong>Void reason:</strong> {sale.voidReason}{" "}
            {sale.voidedBy ? ` (voided by ${sale.voidedBy})` : ""}
          </div>
        )}

        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Line Items</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ padding: "0.5rem", color: "#64748b" }}>SKU</th>
                <th style={{ padding: "0.5rem", color: "#64748b" }}>Name</th>
                <th style={{ padding: "0.5rem", color: "#64748b" }}>Description</th>
                <th style={{ padding: "0.5rem", color: "#64748b", textAlign: "right" }}>Qty</th>
                <th style={{ padding: "0.5rem", color: "#64748b", textAlign: "right" }}>Unit Price</th>
                <th style={{ padding: "0.5rem", color: "#64748b", textAlign: "right" }}>Line Total</th>
                <th style={{ padding: "0.5rem", color: "#64748b" }}>Tax Code</th>
                <th style={{ padding: "0.5rem", color: "#64748b", textAlign: "right" }}>Tax Amount</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={`${sale.receiptNo}-${item.sku}`} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "0.5rem", fontWeight: "500" }}>{item.sku}</td>
                  <td style={{ padding: "0.5rem" }}>{item.name}</td>
                  <td style={{ padding: "0.5rem" }}>{item.description}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{item.qty}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.unitPrice)}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.lineTotal)}</td>
                  <td style={{ padding: "0.5rem" }}>{item.taxCode}</td>
                  <td style={{ padding: "0.5rem", textAlign: "right" }}>{money(item.taxAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
          <button onClick={onPrint} disabled={isLoading}>
            {isLoading ? "Printing…" : "Print"}
          </button>
          {isAdmin && !sale.status?.toLowerCase().includes("voided") && (
            <button
              onClick={() => {}}
              disabled
              style={{ marginLeft: "0.5rem" }}
            >
              Edit (coming soon)
            </button>
          )}
          {isAdmin && !sale.status?.toLowerCase().includes("voided") && (
            <button
              onClick={() => {}}
              disabled
              style={{ marginLeft: "0.5rem" }}
            >
              Void (coming soon)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SalesListProps {
  docTypeFilter: "all" | "Sales Receipt" | "Invoice";
  title: string;
}

export default function SalesList({ docTypeFilter, title }: SalesListProps) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [selectedSale, setSelectedSale] = useState<SaleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const params = new URLSearchParams();
  if (text) params.set("text", text);
  if (docTypeFilter !== "all") params.set("docType", docTypeFilter);
  if (status !== "all") params.set("status", status);
  if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
  if (payment !== "all") params.set("payment", payment);
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));

  const queryKey = ["sales", params.toString()];

  const { data, isLoading, error, refetch } = useQuery<SalesResponse>({
    queryKey,
    queryFn: () => apiGet<SalesResponse>(`/api/sales?${params.toString()}`),
  });

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setText(e.target.value);
    setPage(1);
  }, []);

  const closeDetail = useCallback(() => {
    setSelectedSale(null);
  }, []);

  const fetchSaleDetail = useCallback(async (receiptNo: string) => {
    setDetailLoading(true);
    try {
      const detail = await apiGet<SaleDetail>(`/api/sales/${receiptNo}`);
      setSelectedSale(detail);
    } catch {
      setSelectedSale(null);
      alert("Could not load sale details.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  if (isLoading) {
    return (
      <Shell maxWidth="xl" padding="md">
        <div className="loading">Loading {title.toLowerCase()}…</div>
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
  const summary = data?.summary ?? {
    totalCount: 0, openCount: 0, overdueCount: 0, paidCount: 0,
    voidedCount: 0, balanceDueTotal: 0, netTotal: 0, voidedTotal: 0,
  };
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title={title}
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
            placeholder="Search receipt, customer, item…"
            value={text}
            onChange={handleSearch}
          />
          <GlassSelect
            label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Status</option>
            <option value="completed">Completed</option>
            <option value="voided">Voided</option>
          </GlassSelect>
          <GlassSelect
            label="Payment Status"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payment</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="overdue">Overdue</option>
            <option value="voided">Voided</option>
          </GlassSelect>
          <GlassSelect
            label="Payment Method"
            value={payment}
            onChange={(e) => {
              setPayment(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Payment</option>
            <option value="Cash">Cash</option>
            <option value="GCash">GCash</option>
            <option value="Maya">Maya</option>
            <option value="Bank transfer">Bank transfer</option>
          </GlassSelect>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            placeholder="From"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            placeholder="To"
          />
        </div>

        <div style={{ marginBottom: "0.75rem", fontSize: "0.875rem", color: "#64748b" }}>
          <strong>Summary:</strong>{" "}
          {summary.totalCount} total &bull;{" "}
          {summary.netTotal.toLocaleString("en-PH", {
            style: "currency",
            currency: "PHP",
          })} net &bull;{" "}
          {summary.openCount} open &bull;{" "}
          {summary.overdueCount} overdue &bull;{" "}
          {summary.voidedCount} voided
        </div>

        <GlassTable caption={title}>
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Receipt No.</GlassTableHeader>
              <GlassTableHeader>Date</GlassTableHeader>
              <GlassTableHeader>Doc Date</GlassTableHeader>
              <GlassTableHeader>Customer</GlassTableHeader>
              <GlassTableHeader>User</GlassTableHeader>
              <GlassTableHeader>Subtotal</GlassTableHeader>
              <GlassTableHeader>Discount</GlassTableHeader>
              <GlassTableHeader>Total</GlassTableHeader>
              <GlassTableHeader>Method</GlassTableHeader>
              <GlassTableHeader>Status</GlassTableHeader>
              <GlassTableHeader>Doc Type</GlassTableHeader>
              <GlassTableHeader>Balance</GlassTableHeader>
              <GlassTableHeader>Payment</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {rows.map((row: SaleRow) => (
              <GlassTableRow key={row.receiptNo}>
                <GlassTableCell
                  onClick={() => fetchSaleDetail(row.receiptNo)}
                  style={{
                    cursor: "pointer",
                    textDecoration: "underline",
                    color: "#2563eb",
                    fontWeight: "500",
                  }}
                >
                  {row.receiptNo}
                </GlassTableCell>
                <GlassTableCell>{row.date}</GlassTableCell>
                <GlassTableCell>{row.docDate}</GlassTableCell>
                <GlassTableCell>{row.customerName}</GlassTableCell>
                <GlassTableCell>{row.userName}</GlassTableCell>
                <GlassTableCell>{row.subtotal.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.discount.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.total.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.paymentMethod}</GlassTableCell>
                <GlassTableCell>{row.status}</GlassTableCell>
                <GlassTableCell>{row.docType}</GlassTableCell>
                <GlassTableCell>{row.balanceDue.toFixed(2)}</GlassTableCell>
                <GlassTableCell>{row.paymentStatus}</GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} {title.toLowerCase()}</div>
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

      {selectedSale && (
        <SaleDetailDialog
          sale={selectedSale}
          isAdmin={isAdmin}
          isLoading={detailLoading}
          onClose={closeDetail}
          onPrint={handlePrint}
        />
      )}
    </Shell>
  );
}
