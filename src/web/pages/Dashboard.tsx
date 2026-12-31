import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { apiGet } from "../api";
import { Shell } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassButton } from "../components/GlassButton";
import { GlassSelect } from "../components/GlassSelect";
import { GlassDateInput } from "../components/GlassDateInput";
import { GlassBadge } from "../components/GlassBadge";
import { Skeleton } from "../components/Skeleton";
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

type Period = "1M" | "3M" | "6M" | "12M" | "YTD" | "custom";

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
  stockValueByCategory: Array<{
    category: string;
    value: number;
    share: number;
  }>;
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

const money = (v: number) =>
  v.toLocaleString("en-PH", { style: "currency", currency: "PHP" });

function Delta({
  value,
  label = "vs last month",
}: {
  value: number | null;
  label?: string;
}) {
  if (value === null) {
    return <span className="delta delta--flat">n/a {label}</span>;
  }
  const tone = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return (
    <span className={`delta delta--${tone}`}>
      {value >= 0 ? "+" : ""}
      {value.toFixed(1)}% <span className="delta__label">{label}</span>
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="kpi-grid">
        {Array.from({ length: 5 }, (_, i) => (
          <GlassCard padding="md" key={i}>
            <Skeleton variant="badge" width="45%" />
            <div style={{ height: 10 }} />
            <Skeleton variant="title" width="72%" />
            <div style={{ height: 10 }} />
            <Skeleton variant="text" width="52%" />
          </GlassCard>
        ))}
      </div>
      <div className="dash-grid">
        <GlassCard padding="md" className="span-8">
          <Skeleton variant="title" width="32%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={220} />
        </GlassCard>
        <GlassCard padding="md" className="span-4">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={220} />
        </GlassCard>
      </div>
    </>
  );
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>("1M");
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
        <span className="sr-only">Loading dashboard…</span>
        <DashboardSkeleton />
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell maxWidth="xl" padding="md">
        <div className="error">Error: {(error as Error).message}</div>
        <GlassButton variant="secondary" icon="refresh" onClick={() => refetch()}>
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
  const showCustom = period === "custom";
  const maxTrend = Math.max(...d.salesTrend.map((m) => m.revenue), 1);
  const latestGrossProfit =
    d.salesTrend[d.salesTrend.length - 1]?.grossProfit ?? 0;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Dashboard"
        subtitle={`Snapshot computed in SQL · ${d.activeProducts} active parts · ${d.customers} customers`}
        actions={
          <div className="dashboard-controls">
            <GlassSelect
              aria-label="Dashboard period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </GlassSelect>
            {showCustom && (
              <>
                <GlassDateInput
                  aria-label="Custom period from"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
                <GlassDateInput
                  aria-label="Custom period to"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </>
            )}
            <GlassButton
              variant="secondary"
              icon="refresh"
              onClick={() => refetch()}
            >
              Refresh
            </GlassButton>
          </div>
        }
      />

      <div className="kpi-grid">
        <GlassCard padding="md" className="kpi">
          <div className="kpi__label">This Month Sales</div>
          <div className="kpi__value">{money(d.monthRevenue)}</div>
          <Delta value={d.revenueChangePct} />
        </GlassCard>
        <GlassCard padding="md" className="kpi">
          <div className="kpi__label">Receipts</div>
          <div className="kpi__value">{d.monthReceipts}</div>
          <Delta value={d.receiptsChangePct} />
        </GlassCard>
        <GlassCard padding="md" className="kpi">
          <div className="kpi__label">Units Sold</div>
          <div className="kpi__value">{d.monthUnits}</div>
          <Delta value={d.unitsChangePct} />
        </GlassCard>
        <GlassCard padding="md" className="kpi">
          <div className="kpi__label">Avg Receipt</div>
          <div className="kpi__value">{money(d.averageReceipt)}</div>
          <Delta value={d.averageReceiptChangePct} />
        </GlassCard>
        <GlassCard padding="md" className="kpi">
          <div className="kpi__label">Gross Profit</div>
          <div className="kpi__value">
            {d.grossProfitDataAvailable ? money(latestGrossProfit) : "n/a"}
          </div>
          <div className="kpi__note">
            {d.grossProfitDataAvailable
              ? "Pre-VAT, after discount"
              : "Cost not fully known"}
          </div>
        </GlassCard>
      </div>

      <div className="dash-grid">
        <GlassCard padding="md" className="span-8">
          <div className="card-head">
            <div>
              <h3 className="card-title">Sales Trend</h3>
              <p className="card-sub">
                Revenue includes VAT · {d.salesTrend.length} months
              </p>
            </div>
            <GlassBadge tone="info" plain>
              {PERIODS.find((p) => p.value === period)?.label}
            </GlassBadge>
          </div>
          <div className="chart-trend">
            {d.salesTrend.map((m) => {
              const pct = (m.revenue / maxTrend) * 100;
              return (
                <div className="trend-row" key={m.key}>
                  <div className="trend-row__label">
                    <span>{m.month}</span>
                    <span className="muted">{m.key}</span>
                  </div>
                  <div className="trend-row__track">
                    <div
                      className={`trend-row__bar ${
                        m.costKnown ? "" : "trend-row__bar--muted"
                      }`}
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    />
                  </div>
                  <div className="trend-row__value">
                    <span className="num">{money(m.revenue)}</span>
                    <span className="muted num">
                      {m.receipts} rcpt · {m.units} units ·{" "}
                      {m.costKnown ? money(m.grossProfit ?? 0) : "n/a"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="summary-note">
            Gross profit is hidden for months with missing line cost.
          </p>
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">Inventory</h3>
              <p className="card-sub">Retail value and exposure</p>
            </div>
            <GlassBadge
              tone={d.outOfStock > 0 ? "danger" : "success"}
              plain
            >
              {d.outOfStock} out
            </GlassBadge>
          </div>
          <div className="stat-list">
            <div className="stat-row">
              <span className="stat-row__label">Retail value</span>
              <span className="stat-row__value">
                {money(d.inventoryRetailValue)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Units</span>
              <span className="stat-row__value num">{d.inventoryUnits}</span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Avg retail</span>
              <span className="stat-row__value">
                {money(d.averageUnitRetail)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Reorder exposure</span>
              <span className="stat-row__value stat-row__value--warning">
                {money(d.reorderExposureValue)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Potential margin</span>
              <span className="stat-row__value stat-row__value--success">
                {money(d.potentialMarginValue)}
              </span>
            </div>
          </div>
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">AR Summary</h3>
              <p className="card-sub">Open invoice balances</p>
            </div>
          </div>
          <div className="stat-list">
            <div className="stat-row">
              <span className="stat-row__label">
                Unpaid ({d.arSummary.unpaidCount})
              </span>
              <span className="stat-row__value">
                {money(d.arSummary.unpaidTotal)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">
                Overdue ({d.arSummary.overdueCount})
              </span>
              <span className="stat-row__value stat-row__value--danger">
                {money(d.arSummary.overdueTotal)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">
                Paid 30d ({d.arSummary.paid30Count})
              </span>
              <span className="stat-row__value stat-row__value--success">
                {money(d.arSummary.paid30Total)}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">
                Open total ({d.arSummary.openCount})
              </span>
              <span className="stat-row__value">
                {money(d.arSummary.openTotal)}
              </span>
            </div>
          </div>
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">Voids &amp; Adjustments</h3>
              <p className="card-sub">Document control</p>
            </div>
          </div>
          <div className="stat-list">
            <div className="stat-row">
              <span className="stat-row__label">Void rate</span>
              <span className="stat-row__value">{d.voidRatePct.toFixed(1)}%</span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">
                Voided ({d.voidedSales} of {d.totalSales})
              </span>
              <span className="stat-row__value">
                {d.voidedSales > 0 ? (
                  <GlassBadge tone="danger" plain>
                    {d.voidedSales}
                  </GlassBadge>
                ) : (
                  "0"
                )}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Adjustments</span>
              <span className="stat-row__value num">{d.adjustmentsCount}</span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Low / out of stock</span>
              <span className="stat-row__value">
                {d.lowStock} / {d.outOfStock}
              </span>
            </div>
          </div>
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">Year-to-Date ({d.ytdYear})</h3>
              <p className="card-sub">
                {d.ytdFromKey} to {d.ytdToKey}
              </p>
            </div>
          </div>
          <div className="stat-list">
            <div className="stat-row">
              <span className="stat-row__label">Sales (incl. VAT)</span>
              <span className="stat-row__value">{money(d.ytdSales)}</span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Gross profit</span>
              <span className="stat-row__value">
                {d.ytdGrossProfit !== null
                  ? money(d.ytdGrossProfit)
                  : "n/a"}
              </span>
            </div>
            <div className="stat-row">
              <span className="stat-row__label">Margin</span>
              <span className="stat-row__value">
                {d.ytdMarginPct !== null
                  ? `${d.ytdMarginPct.toFixed(1)}%`
                  : "n/a"}
              </span>
            </div>
          </div>
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">Payment Mix</h3>
              <p className="card-sub">Sales receipts only</p>
            </div>
          </div>
          {d.paymentMix.length === 0 ? (
            <div className="empty empty--compact">No payment data.</div>
          ) : (
            <div className="stat-list">
              {d.paymentMix.map((p) => (
                <div className="stat-row" key={p.method}>
                  <span className="stat-row__label">{p.method}</span>
                  <span className="stat-row__value">
                    {money(p.total)}{" "}
                    <span className="muted">({p.count})</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard padding="md" className="span-4">
          <div className="card-head">
            <div>
              <h3 className="card-title">Stock Value by Category</h3>
              <p className="card-sub">Share of retail value</p>
            </div>
          </div>
          {d.stockValueByCategory.length === 0 ? (
            <div className="empty empty--compact">No inventory data.</div>
          ) : (
            <div className="stat-list">
              {d.stockValueByCategory.map((c) => (
                <div className="stat-row" key={c.category}>
                  <span className="stat-row__label">{c.category}</span>
                  <span className="stat-row__value">
                    {money(c.value)}{" "}
                    <span className="muted">({c.share.toFixed(0)}%)</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard padding="md" className="span-6">
          <div className="card-head">
            <div>
              <h3 className="card-title">Category Sales</h3>
              <p className="card-sub">Discount allocated to lines, excl. VAT</p>
            </div>
          </div>
          <GlassTable caption="Sales by category" className="card-rows">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>Category</GlassTableHeader>
                <GlassTableHeader numeric>Revenue</GlassTableHeader>
              </GlassTableRow>
            </GlassTableHead>
            <GlassTableBody>
              {d.categorySales.map((c) => (
                <GlassTableRow key={c.category}>
                  <GlassTableCell label="Category">{c.category}</GlassTableCell>
                  <GlassTableCell numeric label="Revenue">{money(c.revenue)}</GlassTableCell>
                </GlassTableRow>
              ))}
            </GlassTableBody>
          </GlassTable>
        </GlassCard>

        <GlassCard padding="md" className="span-6">
          <div className="card-head">
            <div>
              <h3 className="card-title">Top 5 Parts by Quantity</h3>
              <p className="card-sub">Current stock status</p>
            </div>
          </div>
          <GlassTable caption="Top products" className="card-rows">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>SKU</GlassTableHeader>
                <GlassTableHeader>Name</GlassTableHeader>
                <GlassTableHeader numeric>Qty</GlassTableHeader>
                <GlassTableHeader numeric>Revenue</GlassTableHeader>
                <GlassTableHeader>Stock</GlassTableHeader>
              </GlassTableRow>
            </GlassTableHead>
            <GlassTableBody>
              {d.topProducts.map((p) => (
                <GlassTableRow key={p.sku}>
                  <GlassTableCell label="SKU">{p.sku}</GlassTableCell>
                  <GlassTableCell label="Name">{p.name}</GlassTableCell>
                  <GlassTableCell numeric label="Qty">{p.quantity}</GlassTableCell>
                  <GlassTableCell numeric label="Revenue">{money(p.revenue)}</GlassTableCell>
                  <GlassTableCell label="Stock">
                    <GlassBadge
                      tone={
                        p.stockState === "out"
                          ? "danger"
                          : p.stockState === "low"
                            ? "warning"
                            : "success"
                      }
                    >
                      {p.stockQty} · {p.stockState}
                    </GlassBadge>
                  </GlassTableCell>
                </GlassTableRow>
              ))}
            </GlassTableBody>
          </GlassTable>
        </GlassCard>

        <GlassCard padding="md" className="span-7">
          <div className="card-head">
            <div>
              <h3 className="card-title">Stock Alerts ({d.alerts.length})</h3>
              <p className="card-sub">Up to 50 low or out-of-stock parts</p>
            </div>
          </div>
          {d.alerts.length === 0 ? (
            <div className="empty empty--compact">No stock alerts.</div>
          ) : (
            <GlassTable caption="Low stock and out of stock items" className="card-rows">
              <GlassTableHead>
                <GlassTableRow>
                  <GlassTableHeader>SKU</GlassTableHeader>
                  <GlassTableHeader>Name</GlassTableHeader>
                  <GlassTableHeader>Category</GlassTableHeader>
                  <GlassTableHeader numeric>Qty</GlassTableHeader>
                  <GlassTableHeader numeric>Reorder</GlassTableHeader>
                  <GlassTableHeader>State</GlassTableHeader>
                </GlassTableRow>
              </GlassTableHead>
              <GlassTableBody>
                {d.alerts.map((a) => (
                  <GlassTableRow key={a.sku}>
                    <GlassTableCell label="SKU">{a.sku}</GlassTableCell>
                    <GlassTableCell label="Name">{a.name}</GlassTableCell>
                    <GlassTableCell label="Category">{a.category}</GlassTableCell>
                    <GlassTableCell numeric label="Qty">{a.quantity}</GlassTableCell>
                    <GlassTableCell numeric label="Reorder">{a.reorderLevel}</GlassTableCell>
                    <GlassTableCell label="State">
                      <GlassBadge
                        tone={a.state === "out" ? "danger" : "warning"}
                      >
                        {a.state}
                      </GlassBadge>
                    </GlassTableCell>
                  </GlassTableRow>
                ))}
              </GlassTableBody>
            </GlassTable>
          )}
        </GlassCard>

        <GlassCard padding="md" className="span-5">
          <div className="card-head">
            <div>
              <h3 className="card-title">Recent Documents</h3>
              <p className="card-sub">Latest 6 entries</p>
            </div>
          </div>
          <GlassTable caption="Recent receipts and invoices" className="card-rows">
            <GlassTableHead>
              <GlassTableRow>
                <GlassTableHeader>Receipt</GlassTableHeader>
                <GlassTableHeader>Date</GlassTableHeader>
                <GlassTableHeader>Type</GlassTableHeader>
                <GlassTableHeader>Customer</GlassTableHeader>
                <GlassTableHeader numeric>Total</GlassTableHeader>
                <GlassTableHeader>Status</GlassTableHeader>
              </GlassTableRow>
            </GlassTableHead>
            <GlassTableBody>
              {d.recentReceipts.map((r) => (
                <GlassTableRow key={r.receiptNo}>
                  <GlassTableCell label="Receipt">{r.receiptNo}</GlassTableCell>
                  <GlassTableCell label="Date">{r.date}</GlassTableCell>
                  <GlassTableCell label="Type">{r.docType}</GlassTableCell>
                  <GlassTableCell label="Customer">{r.customerName}</GlassTableCell>
                  <GlassTableCell numeric label="Total">{money(r.total)}</GlassTableCell>
                  <GlassTableCell label="Status">
                    <GlassBadge
                      tone={
                        r.paymentStatus === "Voided"
                          ? "danger"
                          : r.paymentStatus === "Paid"
                            ? "success"
                            : "warning"
                      }
                    >
                      {r.paymentStatus}
                    </GlassBadge>
                  </GlassTableCell>
                </GlassTableRow>
              ))}
            </GlassTableBody>
          </GlassTable>
        </GlassCard>
      </div>
    </Shell>
  );
}
