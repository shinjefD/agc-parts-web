import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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

const PERIODS: Array<{ value: string; label: string }> = [
  { value: "1M", label: "1 Month" },
  { value: "3M", label: "3 Months" },
  { value: "6M", label: "6 Months" },
  { value: "12M", label: "12 Months" },
  { value: "YTD", label: "Year to Date" },
  { value: "custom", label: "Custom" },
];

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
  const [period, setPeriod] = useState<"1M" | "3M" | "6M" | "12M" | "YTD" | "custom">("1M");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const queryKey = ["dashboard", period, customFrom, customTo];
  const { data, isLoading, error, refetch } = useQuery<DashboardData>({
    queryKey,
    queryFn: () =>
      apiGet<DashboardData>(
        `/api/dashboard?period=${period}${
          period === "custom" ? `&from=${customFrom}&to=${customTo}` : ""
        }`,
      ),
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

  const showCustom = period === "custom";

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Dashboard"
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>
              Period:
            </label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as any)}
              style={{
                fontSize: "0.875rem",
                padding: "0.25rem 0.5rem",
                borderRadius: "0.375rem",
              }}
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            {showCustom && (
              <>
                <label style={{ fontSize: "0.875rem", color: "var(--text-3)", marginLeft: "0.5rem" }}>
                  From:
                </label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  style={{
                    fontSize: "0.875rem",
                    padding: "0.25rem",
                    borderRadius: "0.375rem",
                    marginLeft: "0.25rem",
                  }}
                />
                <label style={{ fontSize: "0.875rem", color: "var(--text-3)", marginLeft: "0.5rem" }}>
                  To:
                </label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  style={{
                    fontSize: "0.875rem",
                    padding: "0.25rem",
                    borderRadius: "0.375rem",
                    marginLeft: "0.25rem",
                  }}
                />
              </>
            )}
            <GlassButton variant="secondary" onClick={() => refetch()}>
              Refresh
            </GlassButton>
          </div>
        }
      />

      {/* Headline metrics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(14rem, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>This Month Sales</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.monthRevenue)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.revenueChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>Receipts</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthReceipts}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.receiptsChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>Units Sold</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{d.monthUnits}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.unitsChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>Avg Receipt</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>{money(d.averageReceipt)}</div>
          <div style={{ fontSize: "0.875rem", marginTop: "0.25rem" }}>
            {formatPct(d.averageReceiptChangePct)} vs last month
          </div>
        </GlassCard>
        <GlassCard padding="md">
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>Gross Profit</div>
          <div style={{ fontSize: "1.5rem", fontWeight: "600" }}>
            {d.grossProfitDataAvailable
              ? money(d.salesTrend[d.salesTrend.length - 1]?.grossProfit ?? 0)
              : "n/a"}
          </div>
          <div style={{ fontSize: "0.75rem", marginTop: "0.25rem" }}>
            {d.grossProfitDataAvailable ? "Pre-VAT, after discount" : "Cost not fully known"}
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

      {/* Sales Trend Chart */}
      <GlassCard padding="md" style={{ marginTop: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Sales Trend</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          {d.salesTrend.map((m) => {
            const pct = d.monthRevenue > 0 ? (m.revenue / d.monthRevenue) * 100 : 0;
            return (
              <div key={m.key} style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.875rem" }}>
                <span style={{ width: "4rem", display: "inline-block" }}>{m.month} {m.key}</span>
                <div style={{ flex: 1, height: "0.75rem", background: "var(--border)", borderRadius: "0.375rem", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.max(pct, 0)}%`,
                      background: d.grossProfitDataAvailable ? "var(--success)" : "var(--text-3)",
                    }}
                  />
                </div>
                <span style={{ width: "5rem", textAlign: "right" }}>{money(m.revenue)}</span>
                <span style={{ width: "3rem", textAlign: "right" }}>{m.receipts}</span>
                <span style={{ width: "3rem", textAlign: "right" }}>{m.units}</span>
                <span>
                  {m.costKnown ? money(m.grossProfit ?? 0) : "n/a"}
                </span>
              </div>
            );
          })}
        </div>
      </GlassCard>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(20rem, 1fr))", gap: "0.75rem", marginTop: "1rem" }}>
        {/* YTD */}
        <GlassCard padding="md">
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

        {/* Payment Mix */}
        <GlassCard padding="md">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Payment Mix (Sales Receipts)</h3>
          <div style={{ fontSize: "0.875rem" }}>
            {d.paymentMix.length === 0 ? (
              <div style={{ color: "var(--text-3)" }}>No payment data.</div>
            ) : (
              d.paymentMix.map((p) => (
                <div key={p.method} style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                  <span>{p.method}</span>
                  <span>{money(p.total)} ({p.count})</span>
                </div>
              ))
            )}
          </div>
        </GlassCard>

        {/* Stock Value by Category */}
        <GlassCard padding="md">
          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Stock Value by Category</h3>
          <div style={{ fontSize: "0.875rem" }}>
            {d.stockValueByCategory.length === 0 ? (
              <div style={{ color: "var(--text-3)" }}>No inventory data.</div>
            ) : (
              d.stockValueByCategory.map((c) => (
                <div key={c.category} style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                  <span>{c.category}</span>
                  <span>{money(c.value)} ({c.share.toFixed(0)}%)</span>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>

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
          <div style={{ fontSize: "0.875rem", color: "var(--text-3)" }}>No stock alerts.</div>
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
