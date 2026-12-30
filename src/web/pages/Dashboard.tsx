import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";

interface DashboardData {
  products: number;
  activeProducts: number;
  customers: number;
  sales: number;
  completedSales: number;
  stockIns: number;
  lowStock: number;
  outOfStock: number;
  negative: number;
  adjustmentsCount: number;
  salesTrend: Array<{
    month: string;
    key: string;
    revenue: number;
    receipts: number;
    units: number;
    grossProfit: number | null;
    costKnown: boolean;
  }>;
  monthRevenue: number;
  previousMonthRevenue: number;
  revenueChangePct: number | null;
  monthReceipts: number;
  previousMonthReceipts: number;
  receiptsChangePct: number | null;
  averageReceipt: number;
  averageReceiptChangePct: number | null;
  monthUnits: number;
  previousMonthUnits: number;
  unitsChangePct: number | null;
  grossProfitDataAvailable: boolean;
  ytdYear: string;
  ytdFromKey: string;
  ytdToKey: string;
  ytdSales: number;
  ytdGrossProfit: number | null;
  ytdMarginPct: number | null;
  inventoryRetailValue: number;
  inventoryUnits: number;
  averageUnitRetail: number;
  reorderExposureValue: number;
  potentialMarginValue: number;
  stockValueByCategory: Array<{ category: string; value: number; share: number }>;
  categorySales: Array<{ category: string; revenue: number }>;
  topProducts: Array<{
    sku: string;
    name: string;
    category: string;
    quantity: number;
    revenue: number;
    stockQty: number;
    stockState: string;
  }>;
  arSummary: {
    unpaidTotal: number;
    unpaidCount: number;
    overdueTotal: number;
    overdueCount: number;
    paid30Total: number;
    paid30Count: number;
    openTotal: number;
    openCount: number;
  };
  paymentMix: Array<{ method: string; count: number; total: number }>;
  totalSales: number;
  voidedSales: number;
  voidRatePct: number;
  alerts: Array<{
    sku: string;
    name: string;
    brand: string;
    models: string;
    category: string;
    quantity: number;
    reorderLevel: number;
    state: "out" | "low";
  }>;
  recentReceipts: Array<{
    receiptNo: string;
    date: string;
    docType: string;
    docNumber: string;
    customerName: string;
    total: number;
    status: string;
    paymentStatus: string;
  }>;
}

export default function DashboardPage() {
  const { data, isLoading, error, refetch } = useQuery<DashboardData>({
    queryKey: ["dashboard"],
    queryFn: () => apiGet<DashboardData>("/api/dashboard"),
  });

  if (isLoading) {
    return (
      <div className="shell">
        <div className="loading">Loading dashboard…</div>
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

  if (!data) {
    return (
      <div className="shell">
        <div className="loading">Loading dashboard…</div>
      </div>
    );
  }

  const d = data;

  const formatPct = (v: number | null) =>
    v === null ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

  const money = (v: number) => v.toLocaleString("en-PH", {
    style: "currency",
    currency: "PHP",
  });

  return (
    <div className="shell">
      <h1>Dashboard</h1>
      <button
        className="secondary"
        onClick={() => refetch()}
        style={{ marginBottom: "1rem" }}
      >
        Refresh
      </button>

      {/* Headline metrics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <div className="metric-card">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>This Month Sales</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.monthRevenue)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.revenueChangePct)} vs last month
          </div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Receipts</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthReceipts}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.receiptsChangePct)} vs last month
          </div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Units Sold</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthUnits}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.unitsChangePct)} vs last month
          </div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Avg Receipt</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.averageReceipt)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.averageReceiptChangePct)} vs last month
          </div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Gross Profit</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>
            {d.grossProfitDataAvailable ? money(d.monthRevenue * 0.3) : "n/a"}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(20rem, 1fr))", gap: "0.75rem" }}>
        {/* Inventory */}
        <div className="metric-card">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Inventory</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Retail Value: {money(d.inventoryRetailValue)}</div>
            <div>Units: {d.inventoryUnits}</div>
            <div>Avg Retail: {money(d.averageUnitRetail)}</div>
            <div>Reorder Exposure: {money(d.reorderExposureValue)}</div>
            <div>Potential Margin: {money(d.potentialMarginValue)}</div>
          </div>
        </div>

        {/* AR Summary */}
        <div className="metric-card">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>AR Summary</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Unpaid: {money(d.arSummary.unpaidTotal)} ({d.arSummary.unpaidCount})</div>
            <div>Overdue: {money(d.arSummary.overdueTotal)} ({d.arSummary.overdueCount})</div>
            <div>Paid 30d: {money(d.arSummary.paid30Total)} ({d.arSummary.paid30Count})</div>
            <div>Open: {money(d.arSummary.openTotal)} ({d.arSummary.openCount})</div>
          </div>
        </div>

        {/* Voids & Adjustments */}
        <div className="metric-card">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Voids & Adjustments</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Void Rate: {d.voidRatePct.toFixed(1)}%</div>
            <div>Voided: {d.voidedSales} of {d.totalSales}</div>
            <div>Adjustments: {d.adjustmentsCount}</div>
          </div>
        </div>
      </div>

      {/* 24-Month Trend */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>24-Month Sales Trend</h3>
        <table style={{ width: "100%", fontSize: "0.875rem" }}>
          <thead>
            <tr>
              <th>Month</th>
              <th>Revenue</th>
              <th>Receipts</th>
              <th>Units</th>
              <th>Gross Profit</th>
            </tr>
          </thead>
          <tbody>
            {d.salesTrend.map((m) => (
              <tr key={m.key}>
                <td>{m.month} {m.key}</td>
                <td>{money(m.revenue)}</td>
                <td>{m.receipts}</td>
                <td>{m.units}</td>
                <td>
                  {m.costKnown ? money(m.grossProfit ?? 0) : "n/a"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* YTD */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Year-to-Date ({d.ytdYear})</h3>
        <div style={{ fontSize: "0.875rem" }}>
          <div>From: {d.ytdFromKey} to {d.ytdToKey}</div>
          <div>Sales: {money(d.ytdSales)}</div>
          <div>
            Gross Profit:
            {d.ytdGrossProfit !== null ? money(d.ytdGrossProfit) : "n/a"}
          </div>
          <div>
            Margin:
            {d.ytdMarginPct !== null ? d.ytdMarginPct.toFixed(1) + "%" : "n/a"}
          </div>
        </div>
      </div>

      {/* Category Sales */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Category Sales</h3>
        <table style={{ width: "100%", fontSize: "0.875rem" }}>
          <thead>
            <tr><th>Category</th><th>Revenue</th></tr>
          </thead>
          <tbody>
            {d.categorySales.map((c) => (
              <tr key={c.category}>
                <td>{c.category}</td>
                <td>{money(c.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Top Products */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Top 5 Parts by Quantity</h3>
        <table style={{ width: "100%", fontSize: "0.875rem" }}>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Name</th>
              <th>Qty</th>
              <th>Revenue</th>
              <th>Stock</th>
            </tr>
          </thead>
          <tbody>
            {d.topProducts.map((p) => (
              <tr key={p.sku}>
                <td>{p.sku}</td>
                <td>{p.name}</td>
                <td>{p.quantity}</td>
                <td>{money(p.revenue)}</td>
                <td>{p.stockQty} ({p.stockState})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stock Alerts */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Stock Alerts ({d.alerts.length})</h3>
        {d.alerts.length === 0 ? (
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>No stock alerts.</div>
        ) : (
          <table style={{ width: "100%", fontSize: "0.875rem" }}>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Reorder</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {d.alerts.map((a) => (
                <tr key={a.sku}>
                  <td>{a.sku}</td>
                  <td>{a.name}</td>
                  <td>{a.category}</td>
                  <td>{a.quantity}</td>
                  <td>{a.reorderLevel}</td>
                  <td>{a.state}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Recent Documents */}
      <div className="metric-card" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Recent Documents</h3>
        <table style={{ width: "100%", fontSize: "0.875rem" }}>
          <thead>
            <tr>
              <th>Receipt</th>
              <th>Date</th>
              <th>Type</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {d.recentReceipts.map((r) => (
              <tr key={r.receiptNo}>
                <td>{r.receiptNo}</td>
                <td>{r.date}</td>
                <td>{r.docType}</td>
                <td>{r.customerName}</td>
                <td>{money(r.total)}</td>
                <td>{r.paymentStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
