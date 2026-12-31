import type { Hono } from "hono";
import {
  customerCreateSchema,
} from "../shared/writes.ts";
import {
  customerQuerySchema,
  normalizeCustomerId,
} from "../shared/reads.ts";
import type { AppEnv } from "./auth.ts";
import { requireAdmin, requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import {
  containsPattern,
  dateKeySql,
  dateLabelSql,
  nullableDateKeySql,
  nullableDateLabelSql,
  receiptNoOrderSql,
} from "./read-utils.ts";

interface CustomerBaseRow {
  id: string;
  name: string;
  mobile: string;
  address: string;
  type: string;
  date_added: string;
}

interface CustomerAdminRow extends CustomerBaseRow {
  receipt_count: number;
  total_spent: number;
  ar_balance: number;
  last_purchase: string;
}

interface CustomerSummaryRow {
  completed_count: number;
  total_spent: number;
  total_all: number;
}

interface HistorySaleRow {
  receipt_no: string;
  date: string;
  date_key: string;
  doc_type: string;
  doc_number: string;
  due_date: string;
  due_date_key: string;
  terms: string;
  payment_method: string;
  status: string;
  discount: number;
  total: number;
  balance_due: number;
  payment_status: string;
  voided_at: string;
  voided_by: string;
  void_reason: string;
  units: number;
}

interface HistoryItemRow {
  receipt_no: string;
  sku: string;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

function mapCustomerBase(row: CustomerBaseRow) {
  return {
    customerId: row.id,
    name: row.name,
    mobile: row.mobile,
    address: row.address,
    type: row.type,
    dateAdded: row.date_added,
  };
}

export function registerCustomerRoutes(app: Hono<AppEnv>): void {
  app.get("/api/customers", requireUser, async (c) => {
    const parsed = customerQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: "Choose valid customer filters." }, 400);
    }
    const filters = parsed.data;
    const isAdmin = c.get("user").role === "admin";
    const sql = getDb(c.env);

    const where: string[] = [];
    const whereParams: unknown[] = [];
    const addParam = (value: unknown): string => {
      whereParams.push(value);
      return `$${whereParams.length}`;
    };

    if (filters.hideWalkIn) {
      where.push("c.id <> 'WALK-IN'");
    }
    if (filters.type !== "all") {
      where.push(`c.type = ${addParam(filters.type)}`);
    }
    if (filters.query) {
      const pattern = addParam(containsPattern(filters.query));
      where.push(
        `(c.id ILIKE ${pattern}
          OR c.name ILIKE ${pattern}
          OR c.mobile ILIKE ${pattern}
          OR c.address ILIKE ${pattern}
          OR c.type ILIKE ${pattern})`,
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const baseOrder =
      "CASE WHEN c.id = 'WALK-IN' THEN 0 ELSE 1 END ASC, lower(c.name) ASC, c.id ASC";

    const encoderSorts = new Set(["customer", "contact", "type"]);
    const adminSorts = new Set([
      "customer",
      "contact",
      "type",
      "receipts",
      "spent",
      "arBalance",
      "lastPurchase",
    ]);
    const allowedSorts = isAdmin ? adminSorts : encoderSorts;
    const sortKey = allowedSorts.has(filters.sortBy) ? filters.sortBy : "";

    let orderBy = baseOrder;
    if (sortKey) {
      const direction = filters.sortDir.toUpperCase();
      if (sortKey === "customer") {
        orderBy = `lower(c.name) ${direction}, ${baseOrder}`;
      } else if (sortKey === "contact") {
        orderBy = `lower(c.mobile) ${direction}, ${baseOrder}`;
      } else if (sortKey === "type") {
        orderBy = `lower(c.type) ${direction}, ${baseOrder}`;
      } else if (sortKey === "receipts") {
        orderBy = `COALESCE(st.receipt_count, 0) ${direction}, ${baseOrder}`;
      } else if (sortKey === "spent") {
        orderBy = `COALESCE(st.total_spent, 0) ${direction}, ${baseOrder}`;
      } else if (sortKey === "arBalance") {
        orderBy = `COALESCE(st.ar_balance, 0) ${direction}, ${baseOrder}`;
      } else if (sortKey === "lastPurchase") {
        orderBy = `(st.last_purchase IS NULL) ASC, st.last_purchase ${direction}, ${baseOrder}`;
      }
    }

    const countRows = await query<{ total: number }>(
      sql,
      `SELECT count(*)::int AS total FROM customers c ${whereSql}`,
      whereParams,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(filters.page, pageCount);
    const offset = (page - 1) * filters.pageSize;

    const limitPlaceholder = `$${whereParams.length + 1}`;
    const offsetPlaceholder = `$${whereParams.length + 2}`;
    const rowParams = [...whereParams, filters.pageSize, offset];

    let rows: (CustomerBaseRow & Partial<CustomerAdminRow>)[] = [];
    if (isAdmin) {
      rows = await query<CustomerAdminRow>(
        sql,
        `WITH stats AS (
           SELECT customer_id,
                  count(*)::int AS receipt_count,
                  round(sum(total), 2)::float8 AS total_spent,
                  round(
                    sum(
                      CASE
                        WHEN doc_type = 'Invoice'
                         AND lower(payment_status) IN ('unpaid', 'partial', 'overdue')
                          THEN CASE WHEN balance_due > 0 THEN balance_due ELSE total END
                        ELSE 0
                      END
                    ),
                    2
                  )::float8 AS ar_balance,
                  max(doc_date) AS last_purchase
             FROM sales
            WHERE status <> 'Voided'
            GROUP BY customer_id
         )
         SELECT c.id,
                c.name,
                c.mobile,
                c.address,
                c.type,
                ${dateLabelSql("c.created_at")} AS date_added,
                COALESCE(st.receipt_count, 0)::int AS receipt_count,
                COALESCE(st.total_spent, 0)::float8 AS total_spent,
                COALESCE(st.ar_balance, 0)::float8 AS ar_balance,
                ${nullableDateLabelSql("st.last_purchase")} AS last_purchase
           FROM customers c
           LEFT JOIN stats st ON st.customer_id = c.id
           ${whereSql}
          ORDER BY ${orderBy}
          LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
        rowParams,
      );
    } else {
      rows = await query<CustomerBaseRow>(
        sql,
        `SELECT c.id,
                c.name,
                c.mobile,
                c.address,
                c.type,
                ${dateLabelSql("c.created_at")} AS date_added
           FROM customers c
           ${whereSql}
          ORDER BY ${orderBy}
          LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
        rowParams,
      );
    }

    return c.json({
      rows: rows.map((row) => {
        const base = mapCustomerBase(row);
        if (!isAdmin) return base;
        const adminRow = row as CustomerAdminRow;
        return {
          ...base,
          receiptCount: Number(adminRow.receipt_count),
          totalSpent: Number(adminRow.total_spent),
          arBalance: Number(adminRow.ar_balance),
          lastPurchase: adminRow.last_purchase,
        };
      }),
      total,
      page,
      pageSize: filters.pageSize,
      pageCount,
    });
  });

  app.get("/api/customers/:id/history", requireUser, requireAdmin, async (c) => {
    const customerId = normalizeCustomerId(c.req.param("id") ?? "");
    if (!customerId) {
      return c.json({ error: "Choose a valid customer." }, 400);
    }
    const sql = getDb(c.env);

    const [customerRows, summaryRows, receiptRows] = await Promise.all([
      query<CustomerBaseRow>(
        sql,
        `SELECT c.id,
                c.name,
                c.mobile,
                c.address,
                c.type,
                ${dateLabelSql("c.created_at")} AS date_added
           FROM customers c
          WHERE c.id = $1`,
        [customerId],
      ),
      query<CustomerSummaryRow>(
        sql,
        `SELECT
           (SELECT count(*)::int
              FROM sales
             WHERE customer_id = $1 AND status <> 'Voided') AS completed_count,
           round(
             COALESCE(
               (SELECT sum(total)
                  FROM sales
                 WHERE customer_id = $1 AND status <> 'Voided'),
               0
             ),
             2
           )::float8 AS total_spent,
           (SELECT count(*)::int FROM sales WHERE customer_id = $1) AS total_all`,
        [customerId],
      ),
      query<HistorySaleRow>(
        sql,
        `SELECT s.receipt_no,
                ${dateLabelSql("s.doc_date")} AS date,
                ${dateKeySql("s.doc_date")} AS date_key,
                s.doc_type,
                s.doc_number,
                ${nullableDateLabelSql("s.due_date")} AS due_date,
                ${nullableDateKeySql("s.due_date")} AS due_date_key,
                s.terms,
                COALESCE(s.payment_method, '') AS payment_method,
                s.status,
                s.discount::float8 AS discount,
                s.total::float8 AS total,
                s.balance_due::float8 AS balance_due,
                s.payment_status,
                ${nullableDateLabelSql("s.voided_at")} AS voided_at,
                COALESCE(s.voided_by, '') AS voided_by,
                COALESCE(s.void_reason, '') AS void_reason,
                (
                  SELECT COALESCE(sum(i.qty), 0)::int
                    FROM sale_items i
                   WHERE i.receipt_no = s.receipt_no
                ) AS units
           FROM sales s
          WHERE s.customer_id = $1
          ORDER BY s.doc_date DESC, ${receiptNoOrderSql("s.receipt_no")} DESC
          LIMIT 100`,
        [customerId],
      ),
    ]);

    const customerRow = customerRows[0];
    if (!customerRow) {
      return c.json({ error: "Customer not found." }, 404);
    }

    const receiptNos = receiptRows.map((row) => row.receipt_no);
    const itemRows = receiptNos.length
      ? await query<HistoryItemRow>(
          sql,
          `SELECT receipt_no,
                  sku,
                  name,
                  qty::int AS qty,
                  unit_price::float8 AS unit_price,
                  line_total::float8 AS line_total
             FROM sale_items
            WHERE receipt_no = ANY($1::text[])
            ORDER BY receipt_no, line_no`,
          [receiptNos],
        )
      : [];

    const itemsByReceipt = new Map<string, HistoryItemRow[]>();
    for (const item of itemRows) {
      const list = itemsByReceipt.get(item.receipt_no) ?? [];
      list.push(item);
      itemsByReceipt.set(item.receipt_no, list);
    }

    const summary = summaryRows[0] ?? {
      completed_count: 0,
      total_spent: 0,
      total_all: 0,
    };

    return c.json({
      customer: mapCustomerBase(customerRow),
      receiptCount: Number(summary.completed_count),
      totalSpent: Number(summary.total_spent),
      totalReceiptsShown: receiptRows.length,
      totalReceiptsAll: Number(summary.total_all),
      receipts: receiptRows.map((row) => ({
        receiptNo: row.receipt_no,
        date: row.date,
        dateKey: row.date_key,
        docType: row.doc_type,
        docNumber: row.doc_number,
        dueDate: row.due_date,
        dueDateKey: row.due_date_key,
        terms: row.terms,
        paymentMethod: row.payment_method,
        status: row.status,
        discount: Number(row.discount),
        total: Number(row.total),
        balanceDue: Number(row.balance_due),
        paymentStatus: row.payment_status,
        voidedAt: row.voided_at,
        voidedBy: row.voided_by,
        voidReason: row.void_reason,
        units: Number(row.units),
        items: (itemsByReceipt.get(row.receipt_no) ?? []).map((item) => ({
          sku: item.sku,
          name: item.name,
          quantity: Number(item.qty),
          unitPrice: Number(item.unit_price),
          lineTotal: Number(item.line_total),
        })),
      })),
    });
  });

  app.post("/api/customers", requireUser, async (c) => {
    const sql = getDb(c.env);
    const username = c.get("user").username;
    const parsed = customerCreateSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json({ error: "Invalid customer input." }, 400);
    }
    const { clientRequestId, name, type, mobile, address } = parsed.data;

    const rows = await query<any>(
      sql,
      `SELECT * FROM customer_create($1, $2, $3, $4, $5, $6)`,
      [username, clientRequestId, name, type, mobile, address],
    );
    const row = rows[0];
    if (!row?.out_ok) {
      return c.json({ error: row?.out_reason ?? "Customer not created." }, 400);
    }
    return c.json({
      ok: true,
      customer: {
        customerId: row.out_id,
        name: row.out_name,
        mobile: row.out_mobile,
        address: row.out_address,
        type: row.out_type,
        dateAdded: new Date().toISOString(),
      },
    });
  });
}
