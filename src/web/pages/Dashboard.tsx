import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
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
      <Shell maxWidth="xl" padding="md">
        <div className="loading">Loading dashboard…</div>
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

  if (!data) {
    return (
      <Shell maxWidth="xl" padding="md">
        <div className="loading">Loading dashboard…</div>
      </Shell>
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
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Dashboard"
        actions={
          <GlassButton variant="secondary" onClick={() => refetch()}>
            Refresh
          </GlassButton>
        }
      />

      {/* Headline metrics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>This Month Sales</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.monthRevenue)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.revenueChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Receipts</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthReceipts}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.receiptsChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Units Sold</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthUnits}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.unitsChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Avg Receipt</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.averageReceipt)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.averageReceiptChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>Gross Profit</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>
            {d.grossProfitDataAvailable ? money(d.monthRevenue * 0.3) : "n/a"}
          </div>
        </GlassCard>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(20rem, 1fr))", gap: "0.75rem" }}>
        {/* Inventory */}
        <GlassCard padding="md">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Inventory</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Retail Value: {money(d.inventoryRetailValue)}</div>
            <div>Units: {d.inventoryUnits}</div>
            <div>Avg Retail: {money(d.averageUnitRetail)}</div>
            <div>Reorder Exposure: {money(d.reorderExposureValue)}</div>
            <div>Potential Margin: {money(d.potentialMarginValue)}</div>
          </div>
        </GlassCard>

        {/* AR Summary */}
        <GlassCard padding="md">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>AR Summary</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Unpaid: {money(d.arSummary.unpaidTotal)} ({d.arSummary.unpaidCount})</div>
            <div>Overdue: {money(d.arSummary.overdueTotal)} ({d.arSummary.overdueCount})</div>
            <div>Paid 30d: {money(d.arSummary.paid30Total)} ({d.arSummary.paid30Count})</div>
            <div>Open: {money(d.arSummary.openTotal)} ({d.arSummary.openCount})</div>
          </div>
        </GlassCard>

        {/* Voids & Adjustments */}
        <GlassCard padding="md">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Voids & Adjustments</h3>
          <div style={{ fontSize: "0.875rem" }}>
            <div>Void Rate: {d.voidRatePct.toFixed(1)}%</div>
            <div>Voided: {d.voidedSales} of {d.totalSales}</div>
            <div>Adjustments: {d.adjustmentsCount}</div>
          </div>
        </GlassCard>
      </div>

      {/* 24-Month Trend */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>24-Month Sales Trend</h3>
        <GlassTable caption="Monthly sales trend">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Month</GlassTableHeader>
              <GlassTableHeader>Revenue</GlassTableHeader>
              <GlassTableHeader>Receipts</GlassTableHeader>
              <GlassTableHeader>Units</GlassTableHeader>
              <GlassTableHeader>Gross Profit</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {d.salesTrend.map((m) => (
              <GlassTableRow key={m.key}>
                <GlassTableCell>{m.month} {m.key}</GlassTableCell>
                <GlassTableCell>{money(m.revenue)}</GlassTableCell>
                <GlassTableCell>{m.receipts}</GlassTableCell>
                <GlassTableCell>{m.units}</GlassTableCell>
                <GlassTableCell>
                  {m.costKnown ? money(m.grossProfit ?? 0) : "n/a"}
                </GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      {/* YTD */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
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
      </GlassCard>

      {/* Category Sales */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Category Sales</h3>
        <GlassTable caption="Sales by category">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Category</GlassTableHeader>
              <GlassTableHeader>Revenue</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {d.categorySales.map((c) => (
              <GlassTableRow key={c.category}>
                <GlassTableCell>{c.category}</GlassTableCell>
                <GlassTableCell>{money(c.revenue)}</GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      {/* Top Products */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Top 5 Parts by Quantity</h3>
        <GlassTable caption="Top products">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>SKU</GlassTableHeader>
              <GlassTableHeader>Name</GlassTableHeader>
              <GlassTableHeader>Qty</GlassTableHeader>
              <GlassTableHeader>Revenue</GlassTableHeader>
              <GlassTableHeader>Stock</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {d.topProducts.map((p) => (
              <GlassTableRow key={p.sku}>
                <GlassTableCell>{p.sku}</GlassTableCell>
                <GlassTableCell>{p.name}</GlassTableCell>
                <GlassTableCell>{p.quantity}</GlassTableCell>
                <GlassTableCell>{money(p.revenue)}</GlassTableCell>
                <GlassTableCell>{p.stockQty} ({p.stockState})</GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>

      {/* Stock Alerts */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Stock Alerts ({d.alerts.length})</h3>
        {d.alerts.length === 0 ? (
          <div style={{ fontSize: "0.875rem", color: "#64748b" }}>No stock alerts.</div>
        ) : (
          <GlassTable caption="Low stock and out of stock items">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>SKU</GlassTableHeader>
                <GlassTableHeader>Name</GlassTableHeader>
                <GlassTableHeader>Category</GlassTableHeader>
                <GlassTableHeader>Qty</GlassTableHeader>
                <GlassTableHeader>Reorder</GlassTableHeader>
                <GlassTableHeader>State</GlassTableHeader>
              </GlassTableRow>
            </GlassTableHead>
            <GlassTableBody>
              {d.alerts.map((a) => (
                <GlassTableRow key={a.sku}>
                  <GlassTableCell>{a.sku}</GlassTableCell>
                  <GlassTableCell>{a.name}</GlassTableCell>
                  <GlassTableCell>{a.category}</GlassTableCell>
                  <GlassTableCell>{a.quantity}</GlassTableCell>
                  <GlassTableCell>{a.reorderLevel}</GlassTableCell>
                  <GlassTableCell>{a.state}</GlassTableCell>
                </GlassTableRow>
              ))}
            </GlassTableBody>
          </GlassTable>
        )}
      </GlassCard>

      {/* Recent Documents */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Recent Documents</h3>
        <GlassTable caption="Recent receipts and invoices">
          <GlassTableHead>
            <GlassTableRow>
              <GlassTableHeader>Receipt</GlassTableHeader>
              <GlassTableHeader>Date</GlassTableHeader>
              <GlassTableHeader>Type</GlassTableHeader>
              <GlassTableHeader>Customer</GlassTableHeader>
              <GlassTableHeader>Total</GlassTableHeader>
              <GlassTableHeader>Status</GlassTableHeader>
            </GlassTableRow>
          </GlassTableHead>
          <GlassTableBody>
            {d.recentReceipts.map((r) => (
              <GlassTableRow key={r.receiptNo}>
                <GlassTableCell>{r.receiptNo}</GlassTableCell>
                <GlassTableCell>{r.date}</GlassTableCell>
                <GlassTableCell>{r.docType}</GlassTableCell>
                <GlassTableCell>{r.customerName}</GlassTableCell>
                <GlassTableCell>{money(r.total)}</GlassTableCell>
                <GlassTableCell>{r.paymentStatus}</GlassTableCell>
              </GlassTableRow>
            ))}
          </GlassTableBody>
        </GlassTable>
      </GlassCard>
    </Shell>
  );
}
