import type { Hono } from "hono";
import { normalizeReceiptNo, salesQuerySchema } from "../shared/reads.ts";
import type { AppEnv } from "./auth.ts";
import { requireAdmin, requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import {
  containsPattern,
  dateKeySql,
  dateLabelSql,
  naturalOrderSql,
  nullableDateKeySql,
  nullableDateLabelSql,
  receiptNoOrderSql,
} from "./read-utils.ts";

export interface SaleListRow {
  receipt_no: string;
  date: string;
  date_key: string;
  user_name: string;
  customer_id: string;
  customer_name: string;
  customer_mobile: string;
  customer_type: string;
  subtotal: number;
  discount: number;
  total: number;
  payment_method: string;
  status: string;
  doc_type: string;
  doc_number: string;
  doc_date: string;
  doc_date_key: string;
  due_date: string;
  due_date_key: string;
  terms: string;
  tax_mode: string;
  tax_amount: number;
  discount_type: string;
  balance_due: number;
  payment_status: string;
  voided_at: string;
  voided_by: string;
  void_reason: string;
  units: number;
  item_count: number;
}

export function mapSaleListRow(row: SaleListRow) {
  return {
    receiptNo: row.receipt_no,
    date: row.date,
    dateKey: row.date_key,
    userName: row.user_name,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerMobile: row.customer_mobile,
    customerType: row.customer_type,
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    status: row.status,
    docType: row.doc_type,
    docNumber: row.doc_number,
    docDate: row.doc_date,
    docDateKey: row.doc_date_key,
    dueDate: row.due_date,
    dueDateKey: row.due_date_key,
    terms: row.terms,
    taxMode: row.tax_mode,
    taxAmount: Number(row.tax_amount),
    discountType: row.discount_type,
    balanceDue: Number(row.balance_due),
    paymentStatus: row.payment_status,
    voidedAt: row.voided_at,
    voidedBy: row.voided_by,
    voidReason: row.void_reason,
    units: Number(row.units),
    itemCount: Number(row.item_count),
  };
}

interface SummaryRow {
  total_count: number;
  open_count: number;
  overdue_count: number;
  paid_count: number;
  voided_count: number;
  balance_due_total: number;
  net_total: number;
  voided_total: number;
}

interface SaleDetailRow {
  receipt_no: string;
  username: string;
  date: string;
  date_key: string;
  customer_id: string;
  customer_name: string;
  customer_mobile: string;
  customer_type: string;
  subtotal: number;
  discount: number;
  discount_type: string;
  discount_value: number;
  total: number;
  status: string;
  doc_type: string;
  doc_number: string;
  doc_date: string;
  doc_date_key: string;
  due_date: string;
  due_date_key: string;
  terms: string;
  tax_mode: string;
  tax_amount: number;
  balance_due: number;
  payment_status: string;
  payment_method: string;
  voided_at: string;
  voided_by: string;
  void_reason: string;
}

interface SaleItemRow {
  sku: string;
  name: string;
  description: string;
  qty: number;
  unit_price: number;
  line_total: number;
  tax_code: string;
  tax_amount: number;
}

export function registerSalesReadRoutes(app: Hono<AppEnv>): void {
  app.get("/api/sales", requireUser, requireAdmin, async (c) => {
    const parsed = salesQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: "Choose valid receipt filters." }, 400);
    }
    const filters = parsed.data;
    const sql = getDb(c.env);

    const where: string[] = [];
    const params: unknown[] = [];
    const addParam = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };

    if (filters.docType !== "all") {
      where.push(`s.doc_type = ${addParam(filters.docType)}`);
    }
    if (filters.status !== "all") {
      where.push(`lower(s.status) = ${addParam(filters.status)}`);
    }
    if (filters.payment !== "all") {
      where.push(`s.payment_method = ${addParam(filters.payment)}`);
    }
    if (filters.paymentStatus === "voided") {
      where.push(
        "(lower(s.status) = 'voided' OR lower(s.payment_status) = 'voided')",
      );
    } else if (filters.paymentStatus === "paid") {
      where.push(
        "s.status <> 'Voided' AND lower(s.payment_status) = 'paid'",
      );
    } else if (filters.paymentStatus === "unpaid") {
      where.push(
        "s.status <> 'Voided' AND lower(s.payment_status) = 'unpaid'",
      );
    } else if (filters.paymentStatus === "partial") {
      where.push(
        "s.status <> 'Voided' AND lower(s.payment_status) = 'partial'",
      );
    } else if (filters.paymentStatus === "overdue") {
      where.push(
        `s.status <> 'Voided'
         AND lower(s.payment_status) NOT IN ('paid', 'voided')
         AND s.due_date IS NOT NULL
         AND (s.due_date AT TIME ZONE 'Asia/Manila')::date
             < (now() AT TIME ZONE 'Asia/Manila')::date`,
      );
    }
    if (filters.fromDate) {
      where.push(
        `s.doc_date >= (${addParam(filters.fromDate)}::date::timestamp AT TIME ZONE 'Asia/Manila')`,
      );
    }
    if (filters.toDate) {
      where.push(
        `s.doc_date < ((${addParam(filters.toDate)}::date + 1)::timestamp AT TIME ZONE 'Asia/Manila')`,
      );
    }
    if (filters.text) {
      const pattern = addParam(containsPattern(filters.text));
      where.push(`(
        s.receipt_no ILIKE ${pattern}
        OR s.doc_type ILIKE ${pattern}
        OR s.doc_number ILIKE ${pattern}
        OR s.customer_id ILIKE ${pattern}
        OR c.name ILIKE ${pattern}
        OR c.mobile ILIKE ${pattern}
        OR s.username ILIKE ${pattern}
        OR COALESCE(s.payment_method, '') ILIKE ${pattern}
        OR s.status ILIKE ${pattern}
        OR EXISTS (
          SELECT 1
            FROM sale_items si
           WHERE si.receipt_no = s.receipt_no
             AND (si.name ILIKE ${pattern} OR si.sku ILIKE ${pattern})
        )
      )`);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const cte = `WITH filtered AS (
      SELECT s.*,
             c.name AS customer_name,
             c.mobile AS customer_mobile,
             c.type AS customer_type,
             COALESCE(it.units, 0)::int AS units,
             COALESCE(it.item_count, 0)::int AS item_count
        FROM sales s
        JOIN customers c ON c.id = s.customer_id
        LEFT JOIN (
          SELECT receipt_no,
                 count(*)::int AS item_count,
                 sum(qty)::int AS units
            FROM sale_items
           GROUP BY receipt_no
        ) it ON it.receipt_no = s.receipt_no
        ${whereSql}
    )`;

    const summaryRows = await query<SummaryRow>(
      sql,
      `${cte}
       SELECT count(*)::int AS total_count,
              count(*) FILTER (
                WHERE NOT (f.status = 'Voided' OR f.payment_status = 'Voided')
                  AND f.doc_type = 'Invoice'
                  AND (
                    f.balance_due > 0.004
                    OR lower(f.payment_status) IN ('unpaid', 'partial')
                  )
              )::int AS open_count,
              count(*) FILTER (
                WHERE NOT (f.status = 'Voided' OR f.payment_status = 'Voided')
                  AND f.doc_type = 'Invoice'
                  AND (
                    f.balance_due > 0.004
                    OR lower(f.payment_status) IN ('unpaid', 'partial')
                  )
                  AND f.due_date IS NOT NULL
                  AND (f.due_date AT TIME ZONE 'Asia/Manila')::date
                      < (now() AT TIME ZONE 'Asia/Manila')::date
              )::int AS overdue_count,
              count(*) FILTER (
                WHERE NOT (f.status = 'Voided' OR f.payment_status = 'Voided')
                  AND lower(f.payment_status) = 'paid'
                  AND NOT (f.doc_type = 'Invoice' AND f.balance_due > 0.004)
              )::int AS paid_count,
              count(*) FILTER (
                WHERE f.status = 'Voided' OR f.payment_status = 'Voided'
              )::int AS voided_count,
              round(
                COALESCE(
                  sum(
                    CASE
                      WHEN NOT (f.status = 'Voided' OR f.payment_status = 'Voided')
                       AND f.doc_type = 'Invoice'
                       AND (
                         f.balance_due > 0.004
                         OR lower(f.payment_status) IN ('unpaid', 'partial')
                       )
                        THEN GREATEST(0, f.balance_due)
                      ELSE 0
                    END
                  ),
                  0
                ),
                2
              )::float8 AS balance_due_total,
              round(
                COALESCE(
                  sum(
                    CASE
                      WHEN NOT (f.status = 'Voided' OR f.payment_status = 'Voided')
                        THEN f.total
                      ELSE 0
                    END
                  ),
                  0
                ),
                2
              )::float8 AS net_total,
              round(
                COALESCE(
                  sum(
                    CASE
                      WHEN f.status = 'Voided' OR f.payment_status = 'Voided'
                        THEN f.total
                      ELSE 0
                    END
                  ),
                  0
                ),
                2
              )::float8 AS voided_total
         FROM filtered f`,
      params,
    );
    const summaryRow = summaryRows[0];
    const total = Number(summaryRow?.total_count ?? 0);
    const summary = {
      totalCount: total,
      openCount: Number(summaryRow?.open_count ?? 0),
      overdueCount: Number(summaryRow?.overdue_count ?? 0),
      paidCount: Number(summaryRow?.paid_count ?? 0),
      voidedCount: Number(summaryRow?.voided_count ?? 0),
      balanceDueTotal: Number(summaryRow?.balance_due_total ?? 0),
      netTotal: Number(summaryRow?.net_total ?? 0),
      voidedTotal: Number(summaryRow?.voided_total ?? 0),
    };

    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(filters.page, pageCount);
    const offset = (page - 1) * filters.pageSize;

    const sortDefinitions: Record<
      string,
      { expression: string; text: boolean }
    > = {
      receipt: { expression: receiptNoOrderSql("f.receipt_no"), text: false },
      date: { expression: "f.created_at", text: false },
      customer: { expression: "lower(f.customer_name)", text: true },
      encoder: { expression: "lower(f.username)", text: true },
      payment: { expression: "COALESCE(f.payment_method, '')", text: true },
      units: { expression: "f.units", text: false },
      total: { expression: "f.total", text: false },
      status: { expression: "lower(f.status)", text: true },
      doc: { expression: naturalOrderSql("f.doc_number"), text: false },
      issued: { expression: "f.doc_date", text: false },
      dueDate: { expression: nullableDateKeySql("f.due_date"), text: true },
      terms: { expression: "lower(f.terms)", text: true },
      balanceDue: { expression: "f.balance_due", text: false },
      paymentStatus: { expression: "lower(f.payment_status)", text: true },
    };
    const receiptTieBreak = `${receiptNoOrderSql("f.receipt_no")} DESC`;
    const definition = sortDefinitions[filters.sortBy];
    let orderBy: string;
    if (definition) {
      const direction = filters.sortDir.toUpperCase();
      if (definition.text) {
        orderBy = `(${definition.expression} IS NULL OR ${definition.expression} = '') ASC, ${definition.expression} ${direction}`;
      } else {
        orderBy = `${definition.expression} ${direction}`;
      }
      orderBy += `, f.created_at DESC, ${receiptTieBreak}`;
    } else {
      orderBy = `f.created_at DESC, ${receiptTieBreak}`;
    }

    const rowParams = [...params, filters.pageSize, offset];
    const rows = await query<SaleListRow>(
      sql,
      `${cte}
       SELECT f.receipt_no,
              ${dateLabelSql("f.created_at")} AS date,
              ${dateKeySql("f.created_at")} AS date_key,
              f.username AS user_name,
              f.customer_id,
              f.customer_name,
              f.customer_mobile,
              f.customer_type,
              f.subtotal::float8 AS subtotal,
              f.discount::float8 AS discount,
              f.total::float8 AS total,
              COALESCE(f.payment_method, '') AS payment_method,
              f.status,
              f.doc_type,
              f.doc_number,
              ${dateLabelSql("f.doc_date")} AS doc_date,
              ${dateKeySql("f.doc_date")} AS doc_date_key,
              ${nullableDateLabelSql("f.due_date")} AS due_date,
              ${nullableDateKeySql("f.due_date")} AS due_date_key,
              f.terms,
              f.tax_mode,
              f.tax_amount::float8 AS tax_amount,
              f.discount_type,
              f.balance_due::float8 AS balance_due,
              f.payment_status,
              ${nullableDateLabelSql("f.voided_at")} AS voided_at,
              COALESCE(f.voided_by, '') AS voided_by,
              COALESCE(f.void_reason, '') AS void_reason,
              f.units,
              f.item_count
         FROM filtered f
        ORDER BY ${orderBy}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      rowParams,
    );

    return c.json({
      rows: rows.map(mapSaleListRow),
      total,
      page,
      pageSize: filters.pageSize,
      pageCount,
      summary,
    });
  });

  app.get("/api/sales/:receiptNo", requireUser, requireAdmin, async (c) => {
    const receiptNo = normalizeReceiptNo(c.req.param("receiptNo") ?? "");
    if (!receiptNo) {
      return c.json({ error: "Choose a valid receipt." }, 400);
    }
    const sql = getDb(c.env);

    const [saleRows, itemRows] = await Promise.all([
      query<SaleDetailRow>(
        sql,
        `SELECT s.receipt_no,
                s.username,
                ${dateLabelSql("s.created_at")} AS date,
                ${dateKeySql("s.created_at")} AS date_key,
                c.id AS customer_id,
                c.name AS customer_name,
                c.mobile AS customer_mobile,
                c.type AS customer_type,
                s.subtotal::float8 AS subtotal,
                s.discount::float8 AS discount,
                s.discount_type,
                s.discount_value::float8 AS discount_value,
                s.total::float8 AS total,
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
                s.balance_due::float8 AS balance_due,
                s.payment_status,
                COALESCE(s.payment_method, '') AS payment_method,
                ${nullableDateLabelSql("s.voided_at")} AS voided_at,
                COALESCE(s.voided_by, '') AS voided_by,
                COALESCE(s.void_reason, '') AS void_reason
           FROM sales s
           JOIN customers c ON c.id = s.customer_id
          WHERE s.receipt_no = $1`,
        [receiptNo],
      ),
      query<SaleItemRow>(
        sql,
        `SELECT sku,
                name,
                description,
                qty::int AS qty,
                unit_price::float8 AS unit_price,
                line_total::float8 AS line_total,
                tax_code,
                tax_amount::float8 AS tax_amount
           FROM sale_items
          WHERE receipt_no = $1
          ORDER BY line_no`,
        [receiptNo],
      ),
    ]);

    const row = saleRows[0];
    if (!row) {
      return c.json({ error: "Receipt not found." }, 404);
    }

    return c.json({
      receiptNo: row.receipt_no,
      userName: row.username,
      date: row.date,
      dateKey: row.date_key,
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerMobile: row.customer_mobile,
      customerType: row.customer_type,
      subtotal: Number(row.subtotal),
      discount: Number(row.discount),
      discountType: row.discount_type,
      discountValue: Number(row.discount_value),
      total: Number(row.total),
      status: row.status,
      docType: row.doc_type,
      docNumber: row.doc_number,
      docDate: row.doc_date,
      docDateKey: row.doc_date_key,
      dueDate: row.due_date,
      dueDateKey: row.due_date_key,
      terms: row.terms,
      taxMode: row.tax_mode,
      taxAmount: Number(row.tax_amount),
      balanceDue: Number(row.balance_due),
      paymentStatus: row.payment_status,
      paymentMethod: row.payment_method,
      voidedAt: row.voided_at,
      voidedBy: row.voided_by,
      voidReason: row.void_reason,
      items: itemRows.map((item) => ({
        sku: item.sku,
        name: item.name,
        description: item.description,
        quantity: Number(item.qty),
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
        taxCode: item.tax_code,
        taxAmount: Number(item.tax_amount),
      })),
    });
  });
}
