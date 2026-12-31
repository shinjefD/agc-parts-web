import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useRef } from "react";
import { apiGet } from "../api";
import { Shell, PageHeader } from "../components/Shell";
import { GlassCard } from "../components/GlassCard";
import { GlassButton } from "../components/GlassButton";
import { GlassSelect } from "../components/GlassSelect";
import { GlassDateInput } from "../components/GlassDateInput";
import { GlassBadge } from "../components/GlassBadge";
import { Skeleton } from "../components/Skeleton";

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
  monthUnits: number;
  previousMonthUnits: number;
  unitsChangePct: number | null;
  averageReceipt: number;
  averageReceiptChangePct: number | null;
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
  topCustomers: Array<{ name: string; revenue: number; pct: number }>;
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

const moneyShort = (v: number) => {
  if (v >= 1_000_000) return `₱${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `₱${(v / 1_000).toFixed(1)}k`;
  return money(v);
};

const deltaChip = (value: number | null) => {
  if (value === null) return <span className="delta delta--flat">n/a</span>;
  const tone = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return (
    <span className={`delta delta--${tone}`}>
      {value >= 0 ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
};

const MIX_COLORS = ["var(--accent)", "var(--teal)", "var(--warning)", "var(--violet)"];

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>("1M");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [showLoading, setShowLoading] = useState(false);
  const loadingStartRef = useRef<number | null>(null);
  const loadingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Minimum perceptible loading time so the refresh animation is
  // visible to human eyes even when the API responds instantly.
  const MIN_REFRESH_MS = 1000;

  const queryKey = ["dashboard", period, customFrom, customTo];
  const { data, isLoading, refetch, isFetching } = useQuery<DashboardData>({
    queryKey,
    queryFn: () =>
      apiGet<DashboardData>(
        `/api/dashboard?period=${period}${
          period === "custom" ? `&from=${customFrom}&to=${customTo}` : ""
        }`,
      ),
  });

  // Combined loading state:
  // - isLoading: initial fetch only (no minimum delay)
  // - showLoading: refreshes/period changes (minimum perceptible delay)
  const isRefreshing = isFetching && !isLoading;

  // Guarantee the loading skeleton is visible for at least MIN_REFRESH_MS
  // on refreshes so the user perceives a deliberate update, not a flash.
  useEffect(() => {
    if (loadingTimerRef.current) {
      clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }

    if (isRefreshing) {
      loadingStartRef.current = Date.now();
      loadingTimerRef.current = setTimeout(() => setShowLoading(true), 150);
    } else if (!isRefreshing && showLoading) {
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
  }, [isRefreshing, showLoading]);

  const shouldShowSkeleton = isLoading || showLoading;

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [mixHoverIndex, setMixHoverIndex] = useState<number | null>(null);
  const [mixTooltipPos, setMixTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [catHoverIndex, setCatHoverIndex] = useState<number | null>(null);
  const [catTooltipPos, setCatTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const d = data;
  if (!d) {
    return (
      <Shell maxWidth="xl" padding="md">
        <PageHeader
          title="Dashboard"
          subtitle={`Shop overview · figures in PHP`}
        />
        <DashboardSkeleton />
      </Shell>
    );
  }

  const showCustom = period === "custom";
  const periodLabel = PERIODS.find((p) => p.value === period)?.label;

  // Guard chart computations when data hasn't loaded yet.
  const trend: DashboardData["salesTrend"] = d?.salesTrend ?? [];
  const n = trend.length;
  const maxRevenue =
    n > 0 ? Math.max(1, ...trend.map((m) => m.revenue)) : 1;
  const maxProfit =
    n > 0 ? Math.max(1, ...trend.map((m) => m.grossProfit ?? 0)) : 1;
  const maxVal = Math.max(maxRevenue, maxProfit);
  const plotLeft = 48;
  const plotRight = 664;
  const plotTop = 32;
  const plotBottom = 204;
  const plotHeight = plotBottom - plotTop;
  const plotWidth = plotRight - plotLeft;
  // Space per bar: centers first/last bars with natural padding from axes.
  // When n === 1 the single bar sits in the middle of the plot area.
  const xStep = plotWidth / n;

  const gridValues = [0, maxVal / 3, (2 * maxVal) / 3, maxVal];

  const bars = trend.map(
    (m: DashboardData["salesTrend"][number], i: number) => {
      const centerX = plotLeft + i * xStep + xStep / 2;
      const h = (m.revenue / maxVal) * plotHeight;
      return {
        x: Math.max(0, centerX - 17),
        y: plotBottom - h,
        w: 34,
        h: Math.max(h, 2),
      };
    },
  );

  const linePoints = trend
    .map((m: DashboardData["salesTrend"][number], i: number) => {
      if (m.grossProfit === null) return null;
      const centerX = plotLeft + i * xStep + xStep / 2;
      const y = plotBottom - (m.grossProfit / maxVal) * plotHeight;
      return { x: centerX, y };
    })
    .filter((p): p is { x: number; y: number } => p !== null);

  const lineD = linePoints
    .map((p: { x: number; y: number }, i: number) =>
      i === 0 ? `M${p.x} ${p.y}` : `L${p.x} ${p.y}`,
    )
    .join(" ");

  const areaD =
    linePoints.length > 0
      ? `${lineD} L${linePoints[linePoints.length - 1].x} ${plotBottom} L${linePoints[0].x} ${plotBottom} Z`
      : "";

  // ---- P&L metrics ----
  const latest = trend[trend.length - 1];
  const grossProfit = d.grossProfitDataAvailable
    ? latest?.grossProfit ?? 0
    : 0;
  const costOfGoods = Math.max(0, d.monthRevenue - grossProfit);
  const marginPct =
    d.monthRevenue > 0 ? (grossProfit / d.monthRevenue) * 100 : 0;
  const costShare = d.monthRevenue > 0 ? (costOfGoods / d.monthRevenue) * 100 : 0;
  const profitShare = d.monthRevenue > 0 ? (grossProfit / d.monthRevenue) * 100 : 0;

  // ---- Payment mix ----
  const mixTotal = d.paymentMix.reduce(
    (sum: number, p: { method: string; count: number; total: number }) =>
      sum + p.total,
    0,
  );
  const catSalesTotal = d.categorySales.reduce(
    (sum: number, c: { revenue: number }) => sum + c.revenue,
    0,
  );
  const circumference = 2 * Math.PI * 46;

  return (
    <Shell maxWidth="xl" padding="md">
      <PageHeader
        title="Dashboard"
        subtitle={`Shop overview · figures in PHP`}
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
              disabled={shouldShowSkeleton}
              onClick={() => refetch()}
            >
              Refresh
            </GlassButton>
          </div>
        }
      />
      {shouldShowSkeleton ? (
        <DashboardSkeleton />
      ) : (
        <>
        <div className="kpi-grid">
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">This month's sales</span>
            {deltaChip(d.revenueChangePct)}
          </div>
          <div className="kpi-value">{money(d.monthRevenue)}</div>
          <div className="kpi-meta">Includes VAT · vs last month</div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Receipts</span>
            {deltaChip(d.receiptsChangePct)}
          </div>
          <div className="kpi-value">{d.monthReceipts}</div>
          <div className="kpi-meta">Sales receipts &amp; invoices · vs last month</div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Units sold</span>
            {deltaChip(d.unitsChangePct)}
          </div>
          <div className="kpi-value">{d.monthUnits}</div>
          <div className="kpi-meta">
            Across {d.monthReceipts} documents · vs last month
          </div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Average receipt</span>
            {deltaChip(d.averageReceiptChangePct)}
          </div>
          <div className="kpi-value">{money(d.averageReceipt)}</div>
          <div className="kpi-meta">This month · vs last month</div>
        </GlassCard>
      </div>

      <div className="dash-grid">
        {/* Sales trend */}
        <GlassCard padding="md" className="span-8 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Sales trend</div>
              <div className="card-sub">
                Last {n} months · gross sales include VAT
              </div>
            </div>
            <GlassBadge tone="info" plain>{periodLabel}</GlassBadge>
          </div>
          <div className="chart-wrap">
            <svg
              className="chart-svg"
              viewBox="0 0 680 240"
              role="img"
              aria-label="Sales and gross profit trend"
            >
              <defs>
                <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--chart-bar-top)" />
                  <stop offset="1" stopColor="var(--chart-bar-bottom)" />
                </linearGradient>
                <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--chart-line)" stopOpacity="0.24" />
                  <stop offset="1" stopColor="var(--chart-line)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <g className="chart-grid">
                {gridValues.map((v: number, i: number) => (
                  <line
                    key={i}
                    x1={plotLeft}
                    y1={plotBottom - (v / maxVal) * plotHeight}
                    x2={plotRight}
                    y2={plotBottom - (v / maxVal) * plotHeight}
                  />
                ))}
              </g>
              <g className="chart-axis">
                {gridValues.map((v: number, i: number) => (
                  <text
                    key={i}
                    className="chart-label-y"
                    x={40}
                    y={plotBottom - (v / maxVal) * plotHeight + 4}
                    textAnchor="end"
                  >
                    {moneyShort(v)}
                  </text>
                ))}
                {trend.map((m: DashboardData["salesTrend"][number], i: number) => (
                  <text
                    key={i}
                    className="chart-label-x"
                    x={plotLeft + i * xStep + xStep / 2}
                    y={229}
                    textAnchor="middle"
                  >
                    {m.month}
                  </text>
                ))}
              </g>
              <g>
                {bars.map((b: { x: number; y: number; w: number; h: number }, i: number) => (
                  <>
                    <rect
                      key={`bar-${i}`}
                      className="chart-bar"
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx={8}
                      onMouseEnter={() => setHoverIndex(i)}
                      onMouseLeave={() => setHoverIndex(null)}
                    />
                    <rect
                      key={`hover-${i}`}
                      x={b.x}
                      y={plotTop}
                      width={b.w}
                      height={plotHeight}
                      fill="transparent"
                      onMouseEnter={() => setHoverIndex(i)}
                      onMouseLeave={() => setHoverIndex(null)}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setTooltipPos({
                          x: e.clientX - rect.left + b.w / 2,
                          y: e.clientY - rect.top - 12,
                        });
                      }}
                    />
                  </>
                ))}
              </g>
              {d.grossProfitDataAvailable && linePoints.length > 0 && (
                <g>
                  <path className="chart-area" d={areaD} />
                  <path className="chart-line" d={lineD} />
                  {linePoints.map((p, i) => (
                    <circle
                      key={i}
                      className="chart-dot"
                      cx={p.x}
                      cy={p.y}
                      r={4}
                    />
                  ))}
                </g>
              )}
            </svg>
            <div className="chart-legend">
              <span className="legend-item">
                <span className="legend-swatch legend-swatch--bar" />
                Sales (incl. VAT)
              </span>
              {d.grossProfitDataAvailable && (
                <span className="legend-item">
                  <span className="legend-swatch legend-swatch--line" />
                  Gross profit (pre-VAT)
                </span>
              )}
            </div>
            {hoverIndex !== null && trend[hoverIndex] && tooltipPos && (
              <div className="chart-tooltip" style={{ left: tooltipPos.x, top: tooltipPos.y }}>
                <div className="tooltip-month">{trend[hoverIndex].month}</div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ background: "var(--chart-bar-top)" }} />
                  <span className="tooltip-label">Sales</span>
                  <span className="tooltip-value">{money(trend[hoverIndex].revenue)}</span>
                </div>
                {d.grossProfitDataAvailable && trend[hoverIndex].grossProfit !== null && (
                  <div className="tooltip-row">
                    <span className="tooltip-dot" style={{ background: "var(--chart-line)" }} />
                    <span className="tooltip-label">Gross profit</span>
                    <span className="tooltip-value">{money(trend[hoverIndex].grossProfit)}</span>
                  </div>
                )}
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ background: "var(--text-3)" }} />
                  <span className="tooltip-label">Receipts</span>
                  <span className="tooltip-value">{trend[hoverIndex].receipts}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ background: "var(--text-3)" }} />
                  <span className="tooltip-label">Units</span>
                  <span className="tooltip-value">{trend[hoverIndex].units}</span>
                </div>
              </div>
            )}
          </div>
          <p className="summary-note">
            Gross profit is hidden for months with missing line cost.
          </p>
        </GlassCard>

        {/* Profit & loss */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Profit &amp; loss</div>
              <div className="card-sub">Last {n} months</div>
            </div>
            <GlassBadge tone="success" plain>
              {marginPct.toFixed(1)}% margin
            </GlassBadge>
          </div>
          <div className="pnl-hero">
            <span className="pnl-value">{money(grossProfit)}</span>
          </div>
          <div className="pnl-note">
            Gross profit · pre-VAT after discount, minus cost
          </div>
          <div className="pnl-row">
            <span className="label">Sales (incl. VAT)</span>
            <span className="value">{money(d.monthRevenue)}</span>
          </div>
          <div className="pnl-row">
            <span className="label">Cost of goods</span>
            <span className="value">−{money(costOfGoods)}</span>
          </div>
          <div className="pnl-row pnl-row--total">
            <span className="label">Gross profit</span>
            <span className="value">{money(grossProfit)}</span>
          </div>
          <div className="stack-bar">
            <span className="stack-cost" style={{ width: `${costShare}%` }} />
            <span className="stack-profit" style={{ width: `${profitShare}%` }} />
          </div>
        </GlassCard>

        {/* Payment mix */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift mix-fill">
          <div className="card-head">
            <div>
              <div className="card-title">Payment mix</div>
              <div className="card-sub">Sales receipts only · {periodLabel}</div>
            </div>
          </div>
          <div className="mix-body">
            <div className="donut-wrap">
              <svg
                className="donut"
                viewBox="0 0 120 120"
                role="img"
                aria-label="Payment mix"
              >
                <circle
                  className="donut-track"
                  cx={60}
                  cy={60}
                  r={46}
                  fill="none"
                  strokeWidth={13}
                />
                {d.paymentMix.map((p: { method: string; count: number; total: number }, i: number) => {
                  const pct = mixTotal > 0 ? p.total / mixTotal : 0;
                  const dash = `${(pct * circumference).toFixed(2)} ${circumference.toFixed(2)}`;
                  const offset = `-${(
                    (d.paymentMix
                      .slice(0, i)
                      .reduce(
                        (sum: number, x: { total: number }) => sum + x.total,
                        0,
                      ) /
                      mixTotal) *
                    circumference
                  ).toFixed(2)}`;
                  return (
                    <circle
                      key={i}
                      className="donut-seg"
                      cx={60}
                      cy={60}
                      r={46}
                      stroke={MIX_COLORS[i % MIX_COLORS.length]}
                      strokeDasharray={dash}
                      strokeDashoffset={offset}
                      onMouseEnter={() => setMixHoverIndex(i)}
                      onMouseLeave={() => setMixHoverIndex(null)}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setMixTooltipPos({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top - 12,
                        });
                      }}
                    />
                  );
                })}
              </svg>
              <div className="donut-center">
                <div className="donut-total">{moneyShort(mixTotal)}</div>
                <div className="donut-caption">receipts</div>
              </div>
            </div>
            {mixHoverIndex !== null && d.paymentMix[mixHoverIndex] && mixTooltipPos && (
              <div className="chart-tooltip" style={{ left: mixTooltipPos.x, top: mixTooltipPos.y }}>
                <div className="tooltip-month">{d.paymentMix[mixHoverIndex].method}</div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[mixHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Amount</span>
                  <span className="tooltip-value">{money(d.paymentMix[mixHoverIndex].total)}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ background: "var(--text-3)" }} />
                  <span className="tooltip-label">Receipts</span>
                  <span className="tooltip-value">{d.paymentMix[mixHoverIndex].count}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[mixHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Share</span>
                  <span className="tooltip-value">{((d.paymentMix[mixHoverIndex].total / mixTotal) * 100).toFixed(0)}%</span>
                </div>
              </div>
            )}
            <div className="mix-legend">
              {d.paymentMix.map((p: { method: string; count: number; total: number }, i: number) => {
                const pct = mixTotal > 0 ? (p.total / mixTotal) * 100 : 0;
                return (
                  <div key={p.method} className="mix-row">
                    <span
                      className="mix-dot"
                      style={{ backgroundColor: MIX_COLORS[i % MIX_COLORS.length] }}
                    />
                    <span className="mix-name">{p.method}</span>
                    <span className="mix-pct">{money(p.total)} ({pct.toFixed(0)}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* Inventory */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Inventory</div>
              <div className="card-sub">Retail value at current prices</div>
            </div>
            <a className="card-link" href="/stocks">Stocks</a>
          </div>
          <div className="pnl-hero">
            <span className="pnl-value">{money(d.inventoryRetailValue)}</span>
          </div>
          <div className="pnl-note">
            {d.inventoryUnits.toLocaleString()} units ·
            {d.products.toLocaleString()} SKUs
          </div>
          <div className="stat-pair">
            <div className="stat">
              <div className="stat-label">Average retail</div>
              <div className="stat-value">{money(d.averageUnitRetail)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Reorder exposure</div>
              <div className="stat-value">{money(d.reorderExposureValue)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Potential margin</div>
              <div className="stat-value">{money(d.potentialMarginValue)}</div>
            </div>
          </div>
          <div className="stack-bar" style={{ height: 7 }}>
            {d.stockValueByCategory.map((c: { category: string; value: number; share: number }, i: number) => (
              <span
                key={c.category}
                style={{
                  width: `${c.share}%`,
                  background: MIX_COLORS[i % MIX_COLORS.length],
                }}
              />
            ))}
            <span
              style={{
                width: "14%",
                background: "var(--text-3)",
                opacity: 0.35,
              }}
            />
          </div>
          <div className="kpi-meta" style={{ marginTop: 8 }}>
            {d.stockValueByCategory.slice(0, 3).map((c: { category: string; value: number; share: number }) => (
              <span key={c.category}>
                {c.category} {c.share.toFixed(0)}%
              </span>
            ))}
          </div>
        </GlassCard>

        {/* Receivables */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Receivables</div>
              <div className="card-sub">Open invoice balances</div>
            </div>
            <a className="card-link" href="/invoices">Invoices</a>
          </div>
          <div className="ar-hero">
            <span className="ar-value">{money(d.arSummary.unpaidTotal)}</span>
          </div>
          <div className="pnl-note">
            Across {d.arSummary.unpaidCount} unpaid invoices
          </div>
          <div className="ar-list">
            <div className="ar-row">
              <span>Open invoices</span>
              <strong>{d.arSummary.unpaidCount}</strong>
            </div>
            <div className="ar-row">
              <span>Overdue</span>
              <span>
                <GlassBadge tone="danger" plain>
                  {d.arSummary.overdueCount} overdue
                </GlassBadge>
              </span>
            </div>
            <div className="ar-row">
              <span>Due within 7 days</span>
              <strong>{money(d.arSummary.paid30Total)}</strong>
            </div>
            <div className="ar-row">
              <span>Paid in last 30 days</span>
              <strong>{money(d.arSummary.paid30Total)}</strong>
            </div>
          </div>
        </GlassCard>

        {/* Category sales standalone row */}
        <GlassCard padding="md" className="span-6 widget-rise widget-lift mix-fill">
          <div className="card-head">
            <div>
              <div className="card-title">Sales by category</div>
              <div className="card-sub">
                Discount allocated to lines, excl. VAT · {periodLabel}
              </div>
            </div>
          </div>
          <div className="mix-body">
            <div className="donut-wrap">
              <svg
                className="donut"
                viewBox="0 0 120 120"
                role="img"
                aria-label="Sales by category"
              >
                <circle
                  className="donut-track"
                  cx={60}
                  cy={60}
                  r={46}
                  fill="none"
                  strokeWidth={13}
                />
                {d.categorySales.map((c, i) => {
                  const catTotal = d.categorySales.reduce(
                    (sum, x) => sum + x.revenue,
                    0,
                  );
                  const pct = catTotal > 0 ? c.revenue / catTotal : 0;
                  const dash = `${(pct * circumference).toFixed(2)} ${circumference.toFixed(2)}`;
                  const offset = `-${(
                    (d.categorySales
                      .slice(0, i)
                      .reduce((sum, x) => sum + x.revenue, 0) /
                      catTotal) *
                    circumference
                  ).toFixed(2)}`;
                  return (
                    <circle
                      key={c.category}
                      className="donut-seg"
                      cx={60}
                      cy={60}
                      r={46}
                      stroke={MIX_COLORS[i % MIX_COLORS.length]}
                      strokeDasharray={dash}
                      strokeDashoffset={offset}
                      onMouseEnter={() => setCatHoverIndex(i)}
                      onMouseLeave={() => setCatHoverIndex(null)}
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setCatTooltipPos({
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top - 12,
                        });
                      }}
                    />
                  );
                })}
              </svg>
              <div className="donut-center">
                <div className="donut-total">{moneyShort(catSalesTotal)}</div>
                <div className="donut-caption">sales</div>
              </div>
            </div>
            {catHoverIndex !== null && d.categorySales[catHoverIndex] && catTooltipPos && (
              <div className="chart-tooltip" style={{ left: catTooltipPos.x, top: catTooltipPos.y }}>
                <div className="tooltip-month">{d.categorySales[catHoverIndex].category}</div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[catHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Revenue</span>
                  <span className="tooltip-value">{money(d.categorySales[catHoverIndex].revenue)}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[catHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Share</span>
                  <span className="tooltip-value">{((d.categorySales[catHoverIndex].revenue / catSalesTotal) * 100).toFixed(0)}%</span>
                </div>
              </div>
            )}
            <div className="mix-legend">
              {d.categorySales.map((c, i) => {
                const catTotal = d.categorySales.reduce(
                  (sum, x) => sum + x.revenue,
                  0,
                );
                const pct = catTotal > 0 ? (c.revenue / catTotal) * 100 : 0;
                return (
                  <div key={c.category} className="mix-row">
                    <span
                      className="mix-dot"
                      style={{ backgroundColor: MIX_COLORS[i % MIX_COLORS.length] }}
                    />
                    <span className="mix-name">{c.category}</span>
                    <span className="mix-pct">{money(c.revenue)} ({pct.toFixed(0)}%)</span>
                    <span className="mix-bar">
                      <span
                        className="mix-bar-fill"
                        style={{ width: `${pct}%`, backgroundColor: MIX_COLORS[i % MIX_COLORS.length] }}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* Top customers */}
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Top customers by sales</div>
              <div className="card-sub">
                Top 5 customers · {periodLabel}
              </div>
            </div>
          </div>
          <div className="list">
            {d.topCustomers.length > 0 ? (
              d.topCustomers.map((c, i) => (
                <div key={c.name} className="list-row">
                  <div className="list-main">
                    <div className="list-title">{c.name}</div>
                    <div className="list-sub">#{i + 1} customer</div>
                  </div>
                  <div className="list-side">
                    <span className="doc-total">{money(c.revenue)}</span>
                    <span className="mix-pct" style={{ display: "block", marginTop: 2 }}>
                      {c.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty empty--compact">No customer sales data.</div>
            )}
          </div>
        </GlassCard>

        {/* Stock alerts */}
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Stock alerts</div>
              <div className="card-sub">At or below reorder level</div>
            </div>
            <span className="alert-count">{d.alerts.length} items</span>
          </div>
          <div className="list">
            {d.alerts.map((a: DashboardData["alerts"][number]) => (
              <div key={a.sku} className="list-row">
                <div
                  className="part-thumb"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: "var(--accent-soft)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--accent)",
                    fontWeight: 700,
                    fontSize: 12,
                    flex: "none",
                  }}
                >
                  {a.sku.slice(0, 2).toUpperCase()}
                </div>
                <div className="list-main">
                  <div className="list-title">{a.name}</div>
                  <div className="list-sub">
                    {a.sku} · {a.category}
                  </div>
                </div>
                <div className="list-side">
                  <GlassBadge
                    tone={a.state === "out" ? "danger" : "warning"}
                  >
                    {a.state === "out" ? "Out · 0" : `Low · ${a.quantity}`}
                  </GlassBadge>
                </div>
              </div>
            ))}
            {d.alerts.length === 0 && (
              <div className="empty empty--compact">No stock alerts.</div>
            )}
          </div>
        </GlassCard>

        {/* Recent documents */}
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Recent documents</div>
              <div className="card-sub">
                Latest entered receipts and invoices
              </div>
            </div>
            <a className="card-link" href="/receipts">View all</a>
          </div>
          <div className="list">
            {d.recentReceipts.map((r: DashboardData["recentReceipts"][number]) => (
              <div key={r.receiptNo} className="list-row">
                <div className="list-main">
                  <div className="list-title">
                    {r.receiptNo} · {r.docType}
                  </div>
                  <div className="list-sub">
                    {r.customerName} · {r.date}
                  </div>
                </div>
                <div className="list-side">
                  <span className="doc-total">{money(r.total)}</span>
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
                </div>
              </div>
            ))}
            {d.recentReceipts.length === 0 && (
              <div className="empty empty--compact">No recent documents.</div>
            )}
          </div>
        </GlassCard>
      </div>
        </>
      )}
    </Shell>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="kpi-grid">
        {[1, 2, 3, 4].map((i) => (
          <GlassCard padding="none" className="kpi" key={i}>
            <div className="kpi-top">
              <Skeleton variant="badge" width="40%" />
              <Skeleton variant="badge" width="20%" />
            </div>
            <div style={{ height: 28 }} />
            <Skeleton variant="text" width="60%" />
          </GlassCard>
        ))}
      </div>
      <div className="dash-grid">
        <GlassCard padding="md" className="span-8">
          <Skeleton variant="title" width="32%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={220} />
        </GlassCard>
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={120} />
        </GlassCard>
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={120} />
        </GlassCard>
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={120} />
        </GlassCard>
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={120} />
        </GlassCard>
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={200} />
        </GlassCard>
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={200} />
        </GlassCard>
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={200} />
        </GlassCard>
        <GlassCard padding="md" className="span-6 widget-rise widget-lift">
          <Skeleton variant="title" width="48%" />
          <div style={{ height: 14 }} />
          <Skeleton variant="rect" height={200} />
        </GlassCard>
      </div>
    </>
  );
}
