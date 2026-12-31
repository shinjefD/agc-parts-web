import type { Hono } from "hono";
import type { AppEnv } from "./auth.ts";
import { requireAdmin, requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import {
  dateKeySql,
  dateLabelSql,
  nullableDateKeySql,
  nullableDateLabelSql,
  receiptNoOrderSql,
  roundMoney,
  safeDelta,
} from "./read-utils.ts";
import { mapSaleListRow, type SaleListRow } from "./sales.ts";
import { z } from "zod";

const PeriodSchema = z.enum(["1M", "3M", "6M", "12M", "YTD", "custom"]);

interface PeriodBounds {
  from: Date;
  to: Date;
  label: string;
}

function computePeriodBounds(period: string, from?: string, to?: string): PeriodBounds {
  const manilaNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Manila" }),
  );
  const manilaDate = new Date(manilaNow);
  manilaDate.setHours(0, 0, 0, 0);

  const startOfDay = (d: Date) => {
    const r = new Date(d);
    r.setHours(0, 0, 0, 0);
    return r;
  };
  const endOfDay = (d: Date) => {
    const r = new Date(d);
    r.setHours(23, 59, 59, 999);
    return r;
  };

  let fromDate: Date;
  let toDate: Date;
  let label: string;

  const addMonths = (d: Date, m: number) => {
    const r = new Date(d);
    r.setMonth(r.getMonth() + m);
    return r;
  };

  if (period === "custom" && from && to) {
    fromDate = startOfDay(new Date(from));
    toDate = endOfDay(new Date(to));
    label = `Custom ${fromDate.toISOString().slice(0, 10)} to ${toDate.toISOString().slice(0, 10)}`;
  } else {
    toDate = endOfDay(manilaDate);
    switch (period) {
      case "1M":
        fromDate = startOfDay(addMonths(manilaDate, -1));
        fromDate.setDate(1);
        label = "1 Month";
        break;
      case "3M":
        fromDate = startOfDay(addMonths(manilaDate, -3));
        fromDate.setDate(1);
        label = "3 Months";
        break;
      case "6M":
        fromDate = startOfDay(addMonths(manilaDate, -6));
        fromDate.setDate(1);
        label = "6 Months";
        break;
      case "12M":
        fromDate = startOfDay(addMonths(manilaDate, -12));
        fromDate.setDate(1);
        label = "12 Months";
        break;
      case "YTD":
        fromDate = new Date(manilaDate.getFullYear(), 0, 1);
        label = "Year to Date";
        break;
      default:
        fromDate = startOfDay(addMonths(manilaDate, -1));
        fromDate.setDate(1);
        label = "1 Month";
        break;
    }
  }

  return { from: fromDate, to: toDate, label };
}

interface CountsRow {
  products: number;
  active_products: number;
  customers: number;
  sales: number;
  voided_sales: number;
  completed_sales: number;
  stock_ins: number;
  adjustments_count: number;
  negative: number;
  low_stock: number;
  out_of_stock: number;
  inventory_retail_value: number;
  inventory_units: number;
  reorder_exposure_value: number;
  potential_margin_value: number;
}

interface StockCategoryRow {
  category: string;
  value: number;
}

interface AlertRow {
  sku: string;
  name: string;
  brand: string;
  models: string;
  category: string;
  quantity: number;
  reorder_level: number;
  state: "out" | "low";
}

interface TrendRow {
  key: string;
  month: string;
  revenue: number;
  receipts: number;
  units: number;
}

interface ProfitRow {
  key: string;
  gross_profit: number;
  cost_known: boolean;
}

interface CategoryRevenueRow {
  category: string;
  revenue: number;
}

interface TopProductRow {
  sku: string;
  name: string;
  category: string;
  quantity: number;
  revenue: number;
  stock_qty: number;
  stock_state: string;
}

interface ArRow {
  unpaid_total: number;
  unpaid_count: number;
  overdue_total: number;
  overdue_count: number;
  paid30_total: number;
  paid30_count: number;
}

interface PaymentMixRow {
  month_key: string;
  method: string;
  count: number;
  total: number;
}

interface TopCustomerRow {
  customer_id: string;
  customer_name: string;
  revenue: number;
  receipt_count: number;
}

/**
 * Shared discount-allocation CTE. Discount cents are distributed across lines
 * by floor share, with the remainder on the last line, matching the old app.
 * `boundsSql` is a complete SELECT expression producing from_date/to_date columns.
 */
function allocationCtes(boundsSql: string): string {
  const boundsCte = boundsSql
    ? `bounds AS (
         ${boundsSql}
       ),`
    : "";
  const boundsJoin = boundsSql ? "CROSS JOIN bounds b" : "";
  const boundsFilter = boundsSql
    ? `AND s.doc_date >= b.from_date
       AND s.doc_date <= b.to_date`
    : "";

  return `WITH
    ${boundsCte}
    lines AS (
      SELECT s.receipt_no,
             COALESCE(
               NULLIF(s.subtotal, 0),
               sum(i.line_total) OVER (PARTITION BY s.receipt_no)
             ) AS subtotal,
             s.discount,
             i.line_no,
             i.sku,
             i.name,
             i.qty,
             i.line_total,
             CASE
               WHEN i.unit_cost > 0 THEN i.unit_cost
               WHEN COALESCE(p.cost_price, 0) > 0 THEN p.cost_price
               ELSE NULL
             END AS effective_cost,
             COALESCE(p.category, 'Other') AS category,
             COALESCE(p.active, false) AS product_active,
             COALESCE(p.on_hand, 0)::int AS on_hand,
             COALESCE(p.reorder_level, 0)::int AS reorder_level,
             date_trunc('month', s.doc_date AT TIME ZONE 'Asia/Manila')::date AS month_start
        FROM sales s
        JOIN sale_items i ON i.receipt_no = s.receipt_no
        LEFT JOIN products p ON p.sku = i.sku
        ${boundsJoin}
       WHERE s.status <> 'Voided'
         ${boundsFilter}
    ),
    sized AS (
      SELECT l.*,
             round(l.subtotal * 100)::bigint AS sub_cents,
             LEAST(
               round(l.discount * 100)::bigint,
               round(l.subtotal * 100)::bigint
             ) AS disc_cents,
             round(l.line_total * 100)::bigint AS line_cents,
             count(*) OVER (PARTITION BY l.receipt_no) AS line_count,
             row_number() OVER (PARTITION BY l.receipt_no ORDER BY l.line_no) AS rn
        FROM lines l
    ),
    shares AS (
      SELECT sz.*,
             CASE
               WHEN sz.disc_cents <= 0 OR sz.sub_cents <= 0 THEN 0::bigint
               WHEN sz.rn = sz.line_count THEN 0::bigint
               ELSE LEAST(
                 sz.line_cents,
                 floor(
                   (sz.disc_cents::numeric * sz.line_cents::numeric)
                   / sz.sub_cents::numeric
                 )::bigint
               )
             END AS nonlast_share
        FROM sized sz
    ),
    with_prev AS (
      SELECT sh.*,
             COALESCE(
               sum(sh.nonlast_share) OVER (
                 PARTITION BY sh.receipt_no
                 ORDER BY sh.line_no
                 ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
               ),
               0
             )::bigint AS prev_shares
        FROM shares sh
    ),
    allocated AS (
      SELECT wp.receipt_no,
             wp.line_no,
             wp.sku,
             wp.name,
             wp.qty,
             wp.month_start,
             wp.effective_cost,
             wp.category,
             wp.product_active,
             wp.on_hand,
             wp.reorder_level,
             wp.line_cents,
             CASE
               WHEN wp.disc_cents <= 0 OR wp.sub_cents <= 0 THEN 0::bigint
               WHEN wp.rn = wp.line_count THEN LEAST(
                 wp.line_cents,
                 GREATEST(0::bigint, wp.disc_cents - wp.prev_shares)
               )
               ELSE wp.nonlast_share
             END AS share_cents
        FROM with_prev wp
    ),
    final_lines AS (
      SELECT a.receipt_no,
             a.line_no,
             a.sku,
             a.name,
             a.qty,
             a.month_start,
             a.effective_cost,
             a.category,
             a.product_active,
             a.on_hand,
             a.reorder_level,
             (((a.line_cents - a.share_cents)::numeric) / 100) AS net_revenue
        FROM allocated a
    )`;
}

export function registerDashboardRoutes(app: Hono<AppEnv>): void {
  app.get("/api/dashboard", requireUser, requireAdmin, async (c) => {
    const sql = getDb(c.env);

    const periodParam = c.req.query("period");
    const fromParam = c.req.query("from");
    const toParam = c.req.query("to");
    const parsed = PeriodSchema.safeParse(periodParam);
    const period = parsed.success ? parsed.data : "1M";
    const bounds = computePeriodBounds(period, fromParam, toParam);

    const fromTs = Math.floor(bounds.from.getTime() / 1000);
    const toTs = Math.floor(bounds.to.getTime() / 1000);
    const boundsCteSql = `(SELECT to_timestamp(${fromTs}) AT TIME ZONE 'Asia/Manila' AS from_date, to_timestamp(${toTs}) AT TIME ZONE 'Asia/Manila' AS to_date)`;

    const countsQuery = query<CountsRow>(
      sql,
      `SELECT
         (SELECT count(*)::int FROM products) AS products,
         (SELECT count(*)::int FROM products WHERE active) AS active_products,
         (SELECT count(*)::int FROM customers) AS customers,
         (SELECT count(*)::int FROM sales) AS sales,
         (SELECT count(*)::int FROM sales WHERE status = 'Voided') AS voided_sales,
         (SELECT count(*)::int FROM sales WHERE status <> 'Voided') AS completed_sales,
         (SELECT count(*)::int FROM stock_in) AS stock_ins,
         (SELECT count(*)::int FROM stock_adjustments) AS adjustments_count,
         (SELECT count(*)::int FROM products WHERE on_hand < 0) AS negative,
         (SELECT count(*)::int FROM products
           WHERE active AND on_hand > 0 AND on_hand <= reorder_level) AS low_stock,
         (SELECT count(*)::int FROM products
           WHERE active AND on_hand <= 0) AS out_of_stock,
         round(COALESCE(
           (SELECT sum(on_hand::numeric * selling_price) FROM products WHERE active),
           0
         ), 2)::float8 AS inventory_retail_value,
         COALESCE(
           (SELECT sum(on_hand) FROM products WHERE active),
           0
         )::int AS inventory_units,
         round(COALESCE(
           (SELECT sum(GREATEST(1, reorder_level - on_hand) * selling_price)
              FROM products
             WHERE active AND on_hand <= reorder_level),
           0
         ), 2)::float8 AS reorder_exposure_value,
         round(COALESCE(
           (SELECT sum(on_hand * GREATEST(0, selling_price - cost_price))
              FROM products
             WHERE active),
           0
         ), 2)::float8 AS potential_margin_value`,
    );

    const stockCategoryQuery = query<StockCategoryRow>(
      sql,
      `SELECT COALESCE(NULLIF(category, ''), 'Uncategorized') AS category,
              round(sum(on_hand::numeric * selling_price), 2)::float8 AS value
         FROM products
        WHERE active
        GROUP BY 1
        ORDER BY value DESC, category ASC`,
    );

    const alertsQuery = query<AlertRow>(
      sql,
      `SELECT sku,
              name,
              brand,
              models,
              category,
              on_hand::int AS quantity,
              reorder_level::int AS reorder_level,
              CASE WHEN on_hand <= 0 THEN 'out' ELSE 'low' END AS state
         FROM products
        WHERE active
          AND on_hand <= reorder_level
        ORDER BY (CASE WHEN on_hand <= 0 THEN 0 ELSE 1 END) ASC,
                 on_hand ASC,
                 lower(name) ASC,
                 sku ASC
        LIMIT 50`,
    );

    const trendQuery = query<TrendRow>(
      sql,
      `WITH bounds AS ${boundsCteSql},
       months AS (
         SELECT generate_series(
           date_trunc('month', b.from_date AT TIME ZONE 'Asia/Manila'),
           date_trunc('month', b.to_date AT TIME ZONE 'Asia/Manila'),
           interval '1 month'
         )::date AS month_start
          FROM (SELECT 1 AS dummy) _
          CROSS JOIN bounds b
        ),
        units_by_receipt AS (
          SELECT receipt_no, sum(qty)::int AS units
            FROM sale_items
           GROUP BY receipt_no
        ),
        sales_month AS (
          SELECT date_trunc('month', s.doc_date AT TIME ZONE 'Asia/Manila')::date AS month_start,
                 round(sum(s.total), 2)::float8 AS revenue,
                 count(*)::int AS receipts,
                 COALESCE(sum(u.units), 0)::int AS units
            FROM sales s
            CROSS JOIN bounds b
            LEFT JOIN units_by_receipt u ON u.receipt_no = s.receipt_no
           WHERE s.status <> 'Voided'
             AND s.doc_date >= b.from_date
             AND s.doc_date <= b.to_date
           GROUP BY 1
        )
       SELECT to_char(m.month_start, 'YYYY-MM') AS key,
              to_char(m.month_start, 'Mon') AS month,
              COALESCE(sm.revenue, 0)::float8 AS revenue,
              COALESCE(sm.receipts, 0)::int AS receipts,
              COALESCE(sm.units, 0)::int AS units
         FROM months m
         LEFT JOIN sales_month sm ON sm.month_start = m.month_start
        ORDER BY m.month_start`,
    );

    const profitQuery = query<ProfitRow>(
      sql,
      `${allocationCtes(boundsCteSql)}
       SELECT to_char(a.month_start, 'YYYY-MM') AS key,
              round(sum(a.net_revenue - (a.effective_cost * a.qty)), 2)::float8 AS gross_profit,
              bool_and(a.effective_cost IS NOT NULL) AS cost_known
         FROM final_lines a
        GROUP BY a.month_start
        ORDER BY a.month_start`,
    );

    const categoryRevenueQuery = query<CategoryRevenueRow>(
      sql,
      `${allocationCtes(boundsCteSql)}
       SELECT category,
              round(sum(net_revenue), 2)::float8 AS revenue
         FROM final_lines
        GROUP BY category
        ORDER BY revenue DESC, category ASC`,
    );

    const topProductQuery = query<TopProductRow>(
      sql,
      `${allocationCtes(boundsCteSql)}
       SELECT sku,
              name,
              category,
              quantity,
              revenue,
              stock_qty,
              CASE
                WHEN NOT product_active THEN 'inactive'
                WHEN stock_qty <= 0 THEN 'out'
                WHEN stock_qty <= reorder_level THEN 'low'
                ELSE 'ok'
              END AS stock_state
         FROM (
           SELECT sku,
                  (array_agg(name ORDER BY receipt_no, line_no))[1] AS name,
                  category,
                  sum(qty)::int AS quantity,
                  round(sum(net_revenue), 2)::float8 AS revenue,
                  max(on_hand)::int AS stock_qty,
                  bool_or(product_active) AS product_active,
                  max(reorder_level)::int AS reorder_level
             FROM final_lines
            GROUP BY sku, category, on_hand, product_active, reorder_level
         ) t
        ORDER BY quantity DESC, lower(name) ASC
        LIMIT 5`,
    );

    const arQuery = query<ArRow>(
      sql,
      `WITH classified AS (
         SELECT s.doc_type,
                s.payment_status,
                s.total,
                s.balance_due,
                (s.doc_date AT TIME ZONE 'Asia/Manila')::date AS doc_date_manila,
                (
                  s.doc_type = 'Invoice'
                  AND (
                    s.balance_due > 0.004
                    OR lower(s.payment_status) IN ('unpaid', 'partial', 'overdue')
                  )
                ) AS is_open,
                (
                  lower(s.payment_status) = 'overdue'
                  OR (
                    lower(s.payment_status) IN ('unpaid', 'partial')
                    AND s.balance_due > 0
                    AND s.due_date IS NOT NULL
                    AND (s.due_date AT TIME ZONE 'Asia/Manila')::date
                        < (now() AT TIME ZONE 'Asia/Manila')::date
                  )
                ) AS is_overdue
           FROM sales s
          WHERE s.status = 'Completed'
     )
     SELECT round(COALESCE(sum(
              CASE
                WHEN is_open AND NOT is_overdue
                  THEN CASE WHEN balance_due > 0 THEN balance_due ELSE total END
                ELSE 0
              END
            ), 0), 2)::float8 AS unpaid_total,
            count(*) FILTER (WHERE is_open AND NOT is_overdue)::int AS unpaid_count,
            round(COALESCE(sum(
              CASE
                WHEN is_open AND is_overdue
                  THEN CASE WHEN balance_due > 0 THEN balance_due ELSE total END
                ELSE 0
              END
            ), 0), 2)::float8 AS overdue_total,
            count(*) FILTER (WHERE is_open AND is_overdue)::int AS overdue_count,
            round(COALESCE(sum(
              CASE
                WHEN doc_type = 'Invoice'
                 AND NOT is_open
                 AND payment_status = 'Paid'
                 AND doc_date_manila >= ((now() AT TIME ZONE 'Asia/Manila')::date - 30)
                  THEN total
                ELSE 0
              END
            ), 0), 2)::float8 AS paid30_total,
            count(*) FILTER (
              WHERE doc_type = 'Invoice'
                AND NOT is_open
                AND payment_status = 'Paid'
                AND doc_date_manila >= ((now() AT TIME ZONE 'Asia/Manila')::date - 30)
            )::int AS paid30_count
       FROM classified`,
    );

    const paymentMixQuery = query<PaymentMixRow>(
      sql,
      `SELECT to_char(doc_date AT TIME ZONE 'Asia/Manila', 'YYYY-MM') AS month_key,
              COALESCE(payment_method, 'Other') AS method,
              count(*)::int AS count,
              round(sum(total), 2)::float8 AS total
         FROM sales
        WHERE status = 'Completed'
          AND doc_type = 'Sales Receipt'
        GROUP BY 1, 2
        ORDER BY month_key ASC, total DESC, method ASC`,
    );

    const topCustomersQuery = query<TopCustomerRow>(
      sql,
      `${allocationCtes(boundsCteSql)}
       SELECT c.id AS customer_id,
              c.name AS customer_name,
              round(sum(f.net_revenue), 2)::float8 AS revenue,
              count(*)::int AS receipt_count
         FROM final_lines f
         JOIN customers c ON c.id = (
           SELECT s2.customer_id FROM sales s2 WHERE s2.receipt_no = f.receipt_no LIMIT 1
         )
        WHERE f.receipt_no IS NOT NULL
        GROUP BY c.id, c.name
        ORDER BY revenue DESC, customer_name ASC
        LIMIT 5`,
    );

    const topCustomersAllTimeQuery = query<TopCustomerRow>(
      sql,
      `SELECT c.id AS customer_id,
             c.name AS customer_name,
             round(sum(s.total), 2)::float8 AS revenue,
             count(*)::int AS receipt_count
        FROM sales s
        JOIN customers c ON c.id = s.customer_id
       WHERE s.status <> 'Voided'
       GROUP BY c.id, c.name
       ORDER BY revenue DESC, customer_name ASC
       LIMIT 5`,
    );

    const recentQuery = query<SaleListRow>(
      sql,
      `SELECT s.receipt_no,
              ${dateLabelSql("s.created_at")} AS date,
              ${dateKeySql("s.created_at")} AS date_key,
              s.username AS user_name,
              c.id AS customer_id,
              c.name AS customer_name,
              c.mobile AS customer_mobile,
              c.type AS customer_type,
              s.subtotal::float8 AS subtotal,
              s.discount::float8 AS discount,
              s.total::float8 AS total,
              COALESCE(s.payment_method, '') AS payment_method,
              s.status,
              s.doc_type,
              s.doc_number,
              ${dateLabelSql("s.doc_date")} AS doc_date,
              ${dateKeySql("s.doc_date")} AS doc_date_key,
              ${nullableDateLabelSql("s.due_date")} AS due_date,
              ${nullableDateKeySql("s.due_date")} AS due_date_key,
              s.terms,
              s.tax_mode,
              s.tax_amount::float8 AS tax_amount,
              s.discount_type,
              s.balance_due::float8 AS balance_due,
              s.payment_status,
              ${nullableDateLabelSql("s.voided_at")} AS voided_at,
              COALESCE(s.voided_by, '') AS voided_by,
              COALESCE(s.void_reason, '') AS void_reason,
              COALESCE(it.units, 0)::int AS units,
              COALESCE(it.item_count, 0)::int AS item_count
         FROM sales s
         JOIN customers c ON c.id = s.customer_id
         LEFT JOIN (
           SELECT receipt_no,
                  sum(qty)::int AS units,
                  count(*)::int AS item_count
             FROM sale_items
            GROUP BY receipt_no
         ) it ON it.receipt_no = s.receipt_no
        ORDER BY s.doc_date DESC, ${receiptNoOrderSql("s.receipt_no")} DESC
        LIMIT 6`,
    );

    const [
      countsRows,
      stockCategoryRows,
      alertRows,
      trendRows,
      profitRows,
      categoryRevenueRows,
      topProductRows,
      arRows,
      paymentMixRows,
      topCustomersRows,
      topCustomersAllTimeRows,
      recentRows,
    ] = await Promise.all([
      countsQuery,
      stockCategoryQuery,
      alertsQuery,
      trendQuery,
      profitQuery,
      categoryRevenueQuery,
      topProductQuery,
      arQuery,
      paymentMixQuery,
      topCustomersQuery,
      topCustomersAllTimeQuery,
      recentQuery,
    ]);

    const counts = countsRows[0];
    if (!counts) {
      throw new Error("Dashboard counts query returned no rows.");
    }

    const profitByKey = new Map(profitRows.map((row) => [row.key, row]));
    const salesTrend = trendRows.map((row) => {
      const profit = profitByKey.get(row.key);
      const costKnown = profit ? Boolean(profit.cost_known) : true;
      return {
        month: row.month,
        key: row.key,
        revenue: Number(row.revenue),
        receipts: Number(row.receipts),
        units: Number(row.units),
        grossProfit:
          !costKnown
            ? null
            : profit
              ? roundMoney(Number(profit.gross_profit))
              : 0,
        costKnown,
      };
    });

    const latest = salesTrend[salesTrend.length - 1] ?? {
      month: "",
      key: "",
      revenue: 0,
      receipts: 0,
      units: 0,
      grossProfit: 0,
      costKnown: true,
    };
    const previous = salesTrend[salesTrend.length - 2] ?? {
      month: "",
      key: "",
      revenue: 0,
      receipts: 0,
      units: 0,
      grossProfit: 0,
      costKnown: true,
    };

    const monthRevenue = Number(latest.revenue);
    const previousMonthRevenue = Number(previous.revenue);
    const monthReceipts = Number(latest.receipts);
    const previousMonthReceipts = Number(previous.receipts);
    const monthUnits = Number(latest.units);
    const previousMonthUnits = Number(previous.units);
    const averageReceipt = monthReceipts ? monthRevenue / monthReceipts : 0;
    const previousAverageReceipt = previousMonthReceipts
      ? previousMonthRevenue / previousMonthReceipts
      : 0;

    const revenueChangePct = safeDelta(
      monthRevenue,
      previousMonthRevenue,
      1000,
    );
    const receiptsChangePct = safeDelta(
      monthReceipts,
      previousMonthReceipts,
      3,
    );
    const averageReceiptChangePct = safeDelta(
      averageReceipt,
      previousAverageReceipt,
      100,
    );
    const unitsChangePct = safeDelta(monthUnits, previousMonthUnits, 5);

    const grossProfitDataAvailable = salesTrend.some(
      (month) => month.grossProfit !== null,
    );

    const currentYear = String(latest.key || "").slice(0, 4);
    const ytdMonths = salesTrend.filter(
      (month) => String(month.key || "").slice(0, 4) === currentYear,
    );
    const ytdYear = currentYear;
    const ytdFromKey = ytdMonths.length ? ytdMonths[0]!.key : "";
    const ytdToKey = ytdMonths.length
      ? ytdMonths[ytdMonths.length - 1]!.key
      : "";
    const ytdSales = roundMoney(
      ytdMonths.reduce((sum, month) => sum + Number(month.revenue), 0),
    );
    const ytdCostKnown =
      ytdMonths.length > 0 &&
      ytdMonths.every((month) => month.grossProfit !== null);
    const ytdGrossProfit = ytdCostKnown
      ? roundMoney(
          ytdMonths.reduce(
            (sum, month) => sum + Number(month.grossProfit ?? 0),
            0,
          ),
        )
      : null;
    const ytdMarginPct =
      ytdCostKnown && ytdSales
        ? roundMoney(((ytdGrossProfit ?? 0) / ytdSales) * 100)
        : null;

    const inventoryRetailValue = Number(counts.inventory_retail_value);
    const inventoryUnits = Number(counts.inventory_units);
    const averageUnitRetail = inventoryUnits
      ? roundMoney(inventoryRetailValue / inventoryUnits)
      : 0;

    const stockValueByCategory = stockCategoryRows
      .map((row) => {
        const value = roundMoney(Number(row.value));
        return {
          category: row.category,
          value,
          share: inventoryRetailValue
            ? roundMoney((value / inventoryRetailValue) * 100)
            : 0,
        };
      })
      .sort(
        (a, b) => b.value - a.value || a.category.localeCompare(b.category),
      );

    const paymentMixByMonth: Record<
      string,
      Record<string, { method: string; count: number; total: number }>
    > = {};
    const paymentMixMap = new Map<
      string,
      { method: string; count: number; total: number }
    >();
    for (const row of paymentMixRows) {
      const entry = {
        method: row.method,
        count: Number(row.count),
        total: roundMoney(Number(row.total)),
      };
      if (!paymentMixByMonth[row.month_key]) {
        paymentMixByMonth[row.month_key] = {};
      }
      paymentMixByMonth[row.month_key]![row.method] = entry;
      const overall = paymentMixMap.get(row.method) ?? {
        method: row.method,
        count: 0,
        total: 0,
      };
      overall.count += entry.count;
      overall.total = roundMoney(overall.total + entry.total);
      paymentMixMap.set(row.method, overall);
    }
    const paymentMix = [...paymentMixMap.values()].sort(
      (a, b) => b.total - a.total || a.method.localeCompare(b.method),
    );

    const arRow = arRows[0];
    const unpaidTotal = roundMoney(Number(arRow?.unpaid_total ?? 0));
    const overdueTotal = roundMoney(Number(arRow?.overdue_total ?? 0));
    const unpaidCount = Number(arRow?.unpaid_count ?? 0);
    const overdueCount = Number(arRow?.overdue_count ?? 0);
    const arSummary = {
      unpaidTotal,
      unpaidCount,
      overdueTotal,
      overdueCount,
      paid30Total: roundMoney(Number(arRow?.paid30_total ?? 0)),
      paid30Count: Number(arRow?.paid30_count ?? 0),
      openTotal: roundMoney(unpaidTotal + overdueTotal),
      openCount: unpaidCount + overdueCount,
    };

    const totalSales = Number(counts.sales);
    const voidedSales = Number(counts.voided_sales);
    const voidRatePct = totalSales
      ? roundMoney((voidedSales / totalSales) * 100)
      : 0;

    return c.json({
      products: Number(counts.products),
      activeProducts: Number(counts.active_products),
      customers: Number(counts.customers),
      sales: Number(counts.sales),
      completedSales: Number(counts.completed_sales),
      stockIns: Number(counts.stock_ins),
      lowStock: Number(counts.low_stock),
      outOfStock: Number(counts.out_of_stock),
      negative: Number(counts.negative),
      adjustmentsCount: Number(counts.adjustments_count),
      salesTrend,
      monthRevenue,
      previousMonthRevenue,
      revenueChangePct,
      monthReceipts,
      previousMonthReceipts,
      receiptsChangePct,
      averageReceipt,
      averageReceiptChangePct,
      monthUnits,
      previousMonthUnits,
      unitsChangePct,
      grossProfitDataAvailable,
      ytdYear,
      ytdFromKey,
      ytdToKey,
      ytdSales,
      ytdGrossProfit,
      ytdMarginPct,
      inventoryRetailValue,
      inventoryUnits,
      averageUnitRetail,
      reorderExposureValue: Number(counts.reorder_exposure_value),
      potentialMarginValue: Number(counts.potential_margin_value),
      stockValueByCategory,
      categorySales: categoryRevenueRows.map((row) => ({
        category: row.category,
        revenue: Number(row.revenue),
      })),
      topProducts: topProductRows.map((row) => ({
        sku: row.sku,
        name: row.name,
        category: row.category,
        quantity: Number(row.quantity),
        revenue: Number(row.revenue),
        stockQty: Number(row.stock_qty),
        stockState: row.stock_state,
      })),
      arSummary,
      paymentMix,
      paymentMixByMonth,
      topCustomers: topCustomersRows.map((row) => ({
        name: row.customer_name,
        revenue: Number(row.revenue),
        pct: 0, // computed client-side
      })),
      topCustomersAllTime: topCustomersAllTimeRows.map((row) => ({
        name: row.customer_name,
        revenue: Number(row.revenue),
        pct: 0, // computed client-side
      })),
      totalSales,
      voidedSales,
      voidRatePct,
      alerts: alertRows.map((row) => ({
        sku: row.sku,
        name: row.name,
        brand: row.brand,
        models: row.models,
        category: row.category,
        quantity: Number(row.quantity),
        reorderLevel: Number(row.reorder_level),
        state: row.state,
      })),
      recentReceipts: recentRows.map(mapSaleListRow),
    });
  });
}
