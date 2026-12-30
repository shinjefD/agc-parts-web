import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";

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
      <div className="shell">
        <div className="loading">Loading {title.toLowerCase()}…</div>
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
  const summary = data?.summary ?? {
    totalCount: 0, openCount: 0, overdueCount: 0, paidCount: 0,
    voidedCount: 0, balanceDueTotal: 0, netTotal: 0, voidedTotal: 0,
  };
  const total = data?.total ?? 0;
  const pageCount = data?.pageCount ?? 1;

  return (
    <div className="shell">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h1>{title}</h1>
        <button className="secondary" onClick={() => refetch()}>Refresh</button>
      </div>

      <div style={{ marginBottom: "0.75rem", fontSize: "0.875rem", color: "#64748b" }}>
        <strong>Summary:</strong> {summary.totalCount} total &bull; {summary.netTotal.toLocaleString("en-PH", { style: "currency", currency: "PHP" })} net &bull; {summary.openCount} open &bull; {summary.overdueCount} overdue &bull; {summary.voidedCount} voided
      </div>

      <div className="filter-bar">
        <input
          type="text"
          placeholder="Search receipt, customer, item…"
          value={text}
          onChange={handleSearch}
        />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="all">All Status</option>
          <option value="completed">Completed</option>
          <option value="voided">Voided</option>
        </select>
        <select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}>
          <option value="all">All Payment</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
          <option value="overdue">Overdue</option>
          <option value="voided">Voided</option>
        </select>
        <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }}>
          <option value="all">All Payment</option>
          <option value="Cash">Cash</option>
          <option value="GCash">GCash</option>
          <option value="Maya">Maya</option>
          <option value="Bank transfer">Bank transfer</option>
        </select>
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

      <table>
        <thead>
          <tr>
            <th>Receipt No.</th>
            <th>Date</th>
            <th>Doc Date</th>
            <th>Customer</th>
            <th>User</th>
            <th>Subtotal</th>
            <th>Discount</th>
            <th>Total</th>
            <th>Method</th>
            <th>Status</th>
            <th>Doc Type</th>
            <th>Balance</th>
            <th>Payment</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row: SaleRow) => (
            <tr key={row.receiptNo}>
              <td>{row.receiptNo}</td>
              <td>{row.date}</td>
              <td>{row.docDate}</td>
              <td>{row.customerName}</td>
              <td>{row.userName}</td>
              <td>{row.subtotal.toFixed(2)}</td>
              <td>{row.discount.toFixed(2)}</td>
              <td>{row.total.toFixed(2)}</td>
              <td>{row.paymentMethod}</td>
              <td>{row.status}</td>
              <td>{row.docType}</td>
              <td>{row.balanceDue.toFixed(2)}</td>
              <td>{row.paymentStatus}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
        <div>Showing {rows.length} of {total} {title.toLowerCase()}</div>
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
