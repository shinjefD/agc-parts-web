import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
  topCustomersAllTime: Array<{ name: string; revenue: number; pct: number }>;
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

const MIX_COLORS = [
  "var(--chart-color-1)", // blue
  "var(--chart-color-2)", // teal
  "var(--chart-color-3)", // amber
  "var(--chart-color-4)", // violet
  "var(--chart-color-5)", // red
  "var(--chart-color-6)", // emerald
  "var(--chart-color-7)", // pink
  "var(--chart-color-8)", // cyan
  "var(--chart-color-9)", // lime
  "var(--chart-color-10)", // indigo
  "var(--chart-color-11)", // orange
  "var(--chart-color-12)", // rose
];

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>("1M");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const queryKey = ["dashboard", period, customFrom, customTo];
  const { data, isLoading, error, refetch, isFetching } = useQuery<DashboardData>({
    queryKey,
    queryFn: () =>
      apiGet<DashboardData>(
        `/api/dashboard?period=${period}${
          period === "custom" ? `&from=${customFrom}&to=${customTo}` : ""
        }`,
      ),
  });

  // Show skeleton whenever React Query is fetching (initial load,
  // period change, or manual refresh). Using isFetching directly
  // avoids timer race conditions that could leave the skeleton
  // stuck on screen.
  const shouldShowSkeleton = isLoading || isFetching;

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [mixHoverIndex, setMixHoverIndex] = useState<number | null>(null);
  const [mixTooltipPos, setMixTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [invHoverIndex, setInvHoverIndex] = useState<number | null>(null);
  const [invTooltipPos, setInvTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [catHoverIndex, setCatHoverIndex] = useState<number | null>(null);
  const [catTooltipPos, setCatTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const d = data;
  if (error) {
    return (
      <Shell maxWidth="xl" padding="md">
        <PageHeader
          title="Dashboard"
          subtitle={`Shop overview · figures in PHP`}
        />
        <div className="error">
          Failed to load dashboard: {(error as Error).message}
        </div>
        <GlassButton variant="secondary" icon="refresh" onClick={() => refetch()}>
          Retry
        </GlassButton>
      </Shell>
    );
  }
  if (!d || shouldShowSkeleton) {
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

  // Fallbacks so partial API responses never crash the render.
  const monthRevenue = d.monthRevenue ?? 0;
  const monthReceipts = d.monthReceipts ?? 0;
  const monthUnits = d.monthUnits ?? 0;
  const averageReceipt = d.averageReceipt ?? 0;
  const revenueChangePct = d.revenueChangePct ?? null;
  const receiptsChangePct = d.receiptsChangePct ?? null;
  const unitsChangePct = d.unitsChangePct ?? null;
  const averageReceiptChangePct = d.averageReceiptChangePct ?? null;
  const grossProfitDataAvailable = d.grossProfitDataAvailable ?? false;
  const paymentMix = d.paymentMix ?? [];
  const categorySales = d.categorySales ?? [];
  const alerts = d.alerts ?? [];
  const recentReceipts = d.recentReceipts ?? [];
  const topCustomers = d.topCustomers ?? [];
  const topCustomersAllTime = d.topCustomersAllTime ?? [];
  const stockValueByCategory = d.stockValueByCategory ?? [];
  const inventoryRetailValue = d.inventoryRetailValue ?? 0;
  const inventoryUnits = d.inventoryUnits ?? 0;
  const products = d.products ?? 0;
  const averageUnitRetail = d.averageUnitRetail ?? 0;
  const reorderExposureValue = d.reorderExposureValue ?? 0;
  const potentialMarginValue = d.potentialMarginValue ?? 0;
  const arSummary = d.arSummary ?? {
    unpaidTotal: 0,
    unpaidCount: 0,
    overdueTotal: 0,
    overdueCount: 0,
    paid30Total: 0,
    paid30Count: 0,
    openTotal: 0,
    openCount: 0,
  };

  // Compute percentages for top customers widgets.
  const topCustomersPeriodTotal = topCustomers.reduce(
    (sum, c) => sum + c.revenue,
    0,
  );
  const topCustomersWithPct = topCustomers.map((c) => ({
    ...c,
    pct: topCustomersPeriodTotal > 0 ? (c.revenue / topCustomersPeriodTotal) * 100 : 0,
  }));
  const topCustomersAllTimeTotal = topCustomersAllTime.reduce(
    (sum, c) => sum + c.revenue,
    0,
  );
  const topCustomersAllTimeWithPct = topCustomersAllTime.map((c) => ({
    ...c,
    pct: topCustomersAllTimeTotal > 0 ? (c.revenue / topCustomersAllTimeTotal) * 100 : 0,
  }));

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
  const xStep = n > 0 ? plotWidth / n : plotWidth;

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
  const grossProfit = grossProfitDataAvailable
    ? latest?.grossProfit ?? 0
    : 0;
  const costOfGoods = Math.max(0, monthRevenue - grossProfit);
  const marginPct =
    monthRevenue > 0 ? (grossProfit / monthRevenue) * 100 : 0;
  const costShare = monthRevenue > 0 ? (costOfGoods / monthRevenue) * 100 : 0;
  const profitShare = monthRevenue > 0 ? (grossProfit / monthRevenue) * 100 : 0;

  // ---- Payment mix ----
  const mixTotal = paymentMix.reduce(
    (sum: number, p: { method: string; count: number; total: number }) =>
      sum + p.total,
    0,
  );
  const catSalesTotal = categorySales.reduce(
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
            {deltaChip(revenueChangePct)}
          </div>
          <div className="kpi-value">{money(monthRevenue)}</div>
          <div className="kpi-meta">Includes VAT · vs last month</div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Receipts</span>
            {deltaChip(receiptsChangePct)}
          </div>
          <div className="kpi-value">{monthReceipts}</div>
          <div className="kpi-meta">Sales receipts &amp; invoices · vs last month</div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Units sold</span>
            {deltaChip(unitsChangePct)}
          </div>
          <div className="kpi-value">{monthUnits}</div>
          <div className="kpi-meta">
            Across {monthReceipts} documents · vs last month
          </div>
        </GlassCard>
        <GlassCard padding="none" className="kpi widget-rise widget-lift">
          <div className="kpi-top">
            <span className="kpi-label">Average receipt</span>
            {deltaChip(averageReceiptChangePct)}
          </div>
          <div className="kpi-value">{money(averageReceipt)}</div>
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
                          y: -10,
                        });
                      }}
                    />
                  </>
                ))}
              </g>
              {grossProfitDataAvailable && linePoints.length > 0 && (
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
              {grossProfitDataAvailable && (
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
                {grossProfitDataAvailable && trend[hoverIndex].grossProfit !== null && (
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
            <span className="value">{money(monthRevenue)}</span>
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
                {paymentMix.map((p: { method: string; count: number; total: number }, i: number) => {
                  const pct = mixTotal > 0 ? p.total / mixTotal : 0;
                  const dash = `${(pct * circumference).toFixed(2)} ${circumference.toFixed(2)}`;
                  const offset = `-${(
                    (paymentMix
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
                          x: e.clientX - rect.left + rect.width / 2,
                          y: -10,
                        });
                      }}
                    />
                  );
                })}
                {/* Invisible hover overlay for donut segments */}
                <circle
                  cx={60}
                  cy={60}
                  r={52}
                  fill="transparent"
                  pointerEvents="all"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const mx = e.clientX - rect.left;
                    const my = e.clientY - rect.top;
                    const dx = mx - 60;
                    const dy = my - 60;
                    let angle = Math.atan2(-dy, dx) * (180 / Math.PI);
                    angle = (angle + 360) % 360;

                    let cumulative = 0;
                    let hoverIdx = null;
                    for (let i = 0; i < paymentMix.length; i++) {
                      const pct = mixTotal > 0 ? paymentMix[i].total / mixTotal : 0;
                      if (angle < cumulative + pct * 360) {
                        hoverIdx = i;
                        break;
                      }
                      cumulative += pct;
                    }

                    setMixHoverIndex(hoverIdx);
                    setMixTooltipPos({
                      x: mx + rect.width / 2 - 60,
                      y: -10,
                    });
                  }}
                  onMouseLeave={() => setMixHoverIndex(null)}
                />
              </svg>
              <div className="donut-center">
                <div className="donut-total">{moneyShort(mixTotal)}</div>
                <div className="donut-caption">receipts</div>
              </div>
            </div>
            {mixHoverIndex !== null && paymentMix[mixHoverIndex] && mixTooltipPos && (
              <div className="chart-tooltip" style={{ left: mixTooltipPos.x, top: mixTooltipPos.y }}>
                <div className="tooltip-month">{paymentMix[mixHoverIndex].method}</div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[mixHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Amount</span>
                  <span className="tooltip-value">{money(paymentMix[mixHoverIndex].total)}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ background: "var(--text-3)" }} />
                  <span className="tooltip-label">Receipts</span>
                  <span className="tooltip-value">{paymentMix[mixHoverIndex].count}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[mixHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Share</span>
                  <span className="tooltip-value">{((paymentMix[mixHoverIndex].total / mixTotal) * 100).toFixed(0)}%</span>
                </div>
              </div>
            )}
            <div className="mix-legend">
              {paymentMix.map((p: { method: string; count: number; total: number }, i: number) => {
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
            <span className="pnl-value">{money(inventoryRetailValue)}</span>
          </div>
          <div className="pnl-note">
            {inventoryUnits.toLocaleString()} units&nbsp;&middot;&nbsp;{products.toLocaleString()} SKUs
          </div>
          <div className="stat-pair">
            <div className="stat">
              <div className="stat-label">Average retail</div>
              <div className="stat-value">{money(averageUnitRetail)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Reorder exposure</div>
              <div className="stat-value">{money(reorderExposureValue)}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Potential margin</div>
              <div className="stat-value">{money(potentialMarginValue)}</div>
            </div>
          </div>
          <div className="stack-bar" style={{ height: 7 }}>
            {stockValueByCategory.map((c: { category: string; value: number; share: number }, i: number) => (
              <span
                key={c.category}
                style={{
                  width: `${c.share}%`,
                  background: MIX_COLORS[i % MIX_COLORS.length],
                }}
                onMouseEnter={() => setInvHoverIndex(i)}
                onMouseLeave={() => setInvHoverIndex(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setInvTooltipPos({
                    x: e.clientX - rect.left + rect.width / 2,
                    y: -10,
                  });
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
            {stockValueByCategory.slice(0, 3).map((c: { category: string; value: number; share: number }) => (
              <span key={c.category}>
                {c.category} {c.share.toFixed(0)}%
              </span>
            ))}
          </div>
          {invHoverIndex !== null && stockValueByCategory[invHoverIndex] && invTooltipPos && (
            <div className="chart-tooltip" style={{ left: invTooltipPos.x, top: invTooltipPos.y }}>
              <div className="tooltip-month">{stockValueByCategory[invHoverIndex].category}</div>
              <div className="tooltip-row">
                <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[invHoverIndex % MIX_COLORS.length] }} />
                <span className="tooltip-label">Value</span>
                <span className="tooltip-value">{money(stockValueByCategory[invHoverIndex].value)}</span>
              </div>
              <div className="tooltip-row">
                <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[invHoverIndex % MIX_COLORS.length] }} />
                <span className="tooltip-label">Share</span>
                <span className="tooltip-value">{stockValueByCategory[invHoverIndex].share.toFixed(0)}%</span>
              </div>
            </div>
          )}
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
            <span className="ar-value">{money(arSummary.unpaidTotal)}</span>
          </div>
          <div className="pnl-note">
            Across {arSummary.unpaidCount} unpaid invoices
          </div>
          <div className="ar-list">
            <div className="ar-row">
              <span>Open invoices</span>
              <strong>{arSummary.unpaidCount}</strong>
            </div>
            <div className="ar-row">
              <span>Overdue</span>
              <span>
                <GlassBadge tone="danger" plain>
                  {arSummary.overdueCount} overdue
                </GlassBadge>
              </span>
            </div>
            <div className="ar-row">
              <span>Due within 7 days</span>
              <strong>{money(arSummary.paid30Total)}</strong>
            </div>
            <div className="ar-row">
              <span>Paid in last 30 days</span>
              <strong>{money(arSummary.paid30Total)}</strong>
            </div>
          </div>
        </GlassCard>

        {/* Category sales standalone row */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift mix-fill">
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
                {categorySales.map((c, i) => {
                  const pct = catSalesTotal > 0 ? c.revenue / catSalesTotal : 0;
                  const dash = `${(pct * circumference).toFixed(2)} ${circumference.toFixed(2)}`;
                  const offset = `-${(
                    (categorySales
                      .slice(0, i)
                      .reduce((sum, x) => sum + x.revenue, 0) /
                      catSalesTotal) *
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
                          x: e.clientX - rect.left + rect.width / 2,
                          y: -10,
                        });
                      }}
                    />
                  );
                })}
                {/* Invisible hover overlay for donut segments */}
                <circle
                  cx={60}
                  cy={60}
                  r={52}
                  fill="transparent"
                  pointerEvents="all"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const mx = e.clientX - rect.left;
                    const my = e.clientY - rect.top;
                    const dx = mx - 60;
                    const dy = my - 60;
                    let angle = Math.atan2(-dy, dx) * (180 / Math.PI);
                    angle = (angle + 360) % 360;

                    let cumulative = 0;
                    let hoverIdx = null;
                    for (let i = 0; i < categorySales.length; i++) {
                      const pct = catSalesTotal > 0 ? categorySales[i].revenue / catSalesTotal : 0;
                      if (angle < cumulative + pct * 360) {
                        hoverIdx = i;
                        break;
                      }
                      cumulative += pct;
                    }

                    setCatHoverIndex(hoverIdx);
                    setCatTooltipPos({
                      x: mx + rect.width / 2 - 60,
                      y: -10,
                    });
                  }}
                  onMouseLeave={() => setCatHoverIndex(null)}
                />
              </svg>
              <div className="donut-center">
                <div className="donut-total">{moneyShort(catSalesTotal)}</div>
                <div className="donut-caption">sales</div>
              </div>
            </div>
            {catHoverIndex !== null && categorySales[catHoverIndex] && catTooltipPos && (
              <div className="chart-tooltip" style={{ left: catTooltipPos.x, top: catTooltipPos.y }}>
                <div className="tooltip-month">{categorySales[catHoverIndex].category}</div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[catHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Revenue</span>
                  <span className="tooltip-value">{money(categorySales[catHoverIndex].revenue)}</span>
                </div>
                <div className="tooltip-row">
                  <span className="tooltip-dot" style={{ backgroundColor: MIX_COLORS[catHoverIndex % MIX_COLORS.length] }} />
                  <span className="tooltip-label">Share</span>
                  <span className="tooltip-value">{((categorySales[catHoverIndex].revenue / catSalesTotal) * 100).toFixed(0)}%</span>
                </div>
              </div>
            )}
            <div className="mix-legend">
              {categorySales.map((c, i) => {
                const pct = catSalesTotal > 0 ? (c.revenue / catSalesTotal) * 100 : 0;
                return (
                  <div key={c.category} className="mix-row">
                    <span
                      className="mix-dot"
                      style={{ backgroundColor: MIX_COLORS[i % MIX_COLORS.length] }}
                    />
                    <span className="mix-name">{c.category}</span>
                    <span className="mix-pct">{money(c.revenue)} ({pct.toFixed(0)}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* Top customers by sales (period) */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Top customers by sales</div>
              <div className="card-sub">Top 5 · {periodLabel}</div>
            </div>
          </div>
          <div className="list">
            {topCustomersWithPct.length > 0 ? (
              topCustomersWithPct.map((c, i) => (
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

        {/* Top customers by sales (all time) */}
        <GlassCard padding="md" className="span-4 widget-rise widget-lift">
          <div className="card-head">
            <div>
              <div className="card-title">Top customers by sales</div>
              <div className="card-sub">Top 5 · All time</div>
            </div>
          </div>
          <div className="list">
            {topCustomersAllTimeWithPct.length > 0 ? (
              topCustomersAllTimeWithPct.map((c, i) => (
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
            <span className="alert-count">{alerts.length} items</span>
          </div>
          <div className="list">
            {alerts.map((a: DashboardData["alerts"][number]) => (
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
            {alerts.length === 0 && (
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
            {recentReceipts.map((r: DashboardData["recentReceipts"][number]) => (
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
            {recentReceipts.length === 0 && (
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
