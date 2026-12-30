import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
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
                <GlassTableCell>{row.receiptNo}</GlassTableCell>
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
    </Shell>
  );
}
