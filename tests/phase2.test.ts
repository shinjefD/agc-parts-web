import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertDevBranch, getDb, type Db } from "../db/client.ts";
import { requireEnv } from "../db/env.ts";

let sql: Db;

async function rows<T>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await sql.query(text, params)) as unknown as T[];
}

async function scalar<T>(text: string, params: unknown[] = []): Promise<T> {
  const result = await rows<Record<string, T>>(text, params);
  const first = result[0];
  if (!first) throw new Error("Query returned no rows");
  return Object.values(first)[0];
}

beforeAll(async () => {
  sql = getDb();
  await assertDevBranch(sql);
});

afterAll(() => {
  // HTTP driver has no persistent connection to close.
});

describe("Phase 2 migrations and seed on Neon dev", () => {
  it("applies the migration and seeds the expected reference data", async () => {
    const migration = await scalar<string | null>(
      "SELECT version FROM schema_migrations WHERE version = '0001_init'",
    );
    expect(migration).toBe("0001_init");

    const extensions = await rows<{ extname: string }>(
      `SELECT extname
         FROM pg_extension
        WHERE extname IN ('pgcrypto', 'pg_trgm')
        ORDER BY extname`,
    );
    expect(extensions).toHaveLength(2);
    expect(extensions.map((row) => row.extname)).toEqual(
      expect.arrayContaining(["pgcrypto", "pg_trgm"]),
    );

    const counts = await rows<{
      products: number;
      customers: number;
      sales: number;
      sale_items: number;
      stock_in: number;
      stock_adjustments: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM products) AS products,
         (SELECT count(*)::int FROM customers) AS customers,
         (SELECT count(*)::int FROM sales) AS sales,
         (SELECT count(*)::int FROM sale_items) AS sale_items,
         (SELECT count(*)::int FROM stock_in) AS stock_in,
         (SELECT count(*)::int FROM stock_adjustments) AS stock_adjustments`,
    );
    expect(counts[0].products).toBe(4200);
    expect(counts[0].customers).toBe(501);
    expect(counts[0].sales).toBeGreaterThan(1000);
    expect(counts[0].sale_items).toBeGreaterThan(1000);
    expect(counts[0].stock_in).toBeGreaterThan(4000);
    expect(counts[0].stock_adjustments).toBeGreaterThan(0);

    const uniqueSkus = await scalar<number>(
      "SELECT count(DISTINCT sku)::int FROM products",
    );
    expect(uniqueSkus).toBe(4200);

    const walkIn = await rows<{ id: string; type: string; mobile: string }>(
      "SELECT id, type, mobile FROM customers WHERE id = 'WALK-IN'",
    );
    expect(walkIn).toEqual([{ id: "WALK-IN", type: "walk-in", mobile: "N/A" }]);

    const badCustomers = await scalar<number>(
      `SELECT count(*)::int
         FROM customers
        WHERE id <> 'WALK-IN'
          AND (name NOT LIKE '%(DEMO)%' OR mobile !~ '^0900-000-[0-9]{4}$')`,
    );
    expect(badCustomers).toBe(0);

    const badTypes = await scalar<number>(
      `SELECT count(*)::int
         FROM customers
        WHERE type NOT IN ('walk-in', 'mechanic', 'reseller')`,
    );
    expect(badTypes).toBe(0);

    const badSales = await scalar<number>(
      `SELECT count(*)::int
         FROM sales s
         LEFT JOIN customers c ON c.id = s.customer_id
        WHERE c.id IS NULL`,
    );
    expect(badSales).toBe(0);

    const badLineCounts = await scalar<number>(
      `SELECT count(*)::int
         FROM sales s
         LEFT JOIN (
           SELECT receipt_no, count(*)::int AS line_count
             FROM sale_items
            GROUP BY receipt_no
         ) i ON i.receipt_no = s.receipt_no
        WHERE COALESCE(i.line_count, 0) < 1 OR COALESCE(i.line_count, 0) > 40`,
    );
    expect(badLineCounts).toBe(0);

    const users = await rows<{
      username: string;
      display_name: string;
      role: string;
      active: boolean;
      failed_attempts: number;
      locked_until: string | null;
      admin_pin_ok: boolean;
      encoder_pin_ok: boolean;
    }>(
      `SELECT username,
              display_name,
              role,
              active,
              failed_attempts,
              locked_until,
              pin_hash = crypt($1, pin_hash) AS admin_pin_ok,
              pin_hash = crypt($2, pin_hash) AS encoder_pin_ok
         FROM users
        ORDER BY username`,
      [requireEnv("SEED_ADMIN_PIN"), requireEnv("SEED_ENCODER_PIN")],
    );
    expect(users).toHaveLength(2);
    expect(users.find((u) => u.username === "encoder")).toMatchObject({
      display_name: "Encoder",
      role: "encoder",
      active: true,
      failed_attempts: 0,
      locked_until: null,
      admin_pin_ok: false,
      encoder_pin_ok: true,
    });
    expect(users.find((u) => u.username === "owner")).toMatchObject({
      display_name: "Owner",
      role: "admin",
      active: true,
      failed_attempts: 0,
      locked_until: null,
      admin_pin_ok: true,
      encoder_pin_ok: false,
    });
  });

  it("keeps products.on_hand exactly equal to the stock ledger with no negatives", async () => {
    const mismatches = await scalar<number>(
      `SELECT count(*)::int
         FROM products p
         LEFT JOIN (
           SELECT sku, SUM(qty_change)::int AS ledger_qty
             FROM stock_movements
            GROUP BY sku
         ) m ON m.sku = p.sku
        WHERE p.on_hand <> COALESCE(m.ledger_qty, 0)`,
    );
    expect(mismatches).toBe(0);

    expect(
      await scalar<number>(
        "SELECT count(*)::int FROM products WHERE on_hand < 0",
      ),
    ).toBe(0);
    expect(
      await scalar<number>("SELECT COALESCE(min(on_hand), 0)::int FROM products"),
    ).toBeGreaterThanOrEqual(0);

    const missingDeliveryLedger = await scalar<number>(
      `SELECT count(*)::int
         FROM stock_in s
         LEFT JOIN stock_movements m
           ON m.ref_id = s.id
          AND m.kind = 'stock_in'
          AND m.sku = s.sku
          AND m.qty_change = s.qty
          AND m.username = s.username
          AND m.created_at = s.created_at
        WHERE m.id IS NULL`,
    );
    expect(missingDeliveryLedger).toBe(0);

    const missingAdjustmentLedger = await scalar<number>(
      `SELECT count(*)::int
         FROM stock_adjustments a
         LEFT JOIN stock_movements m
           ON m.ref_id = a.id
          AND m.kind = 'adjustment'
          AND m.sku = a.sku
          AND m.qty_change = a.qty_change
          AND m.username = a.username
          AND m.created_at = a.created_at
        WHERE m.id IS NULL`,
    );
    expect(missingAdjustmentLedger).toBe(0);

    const missingSaleLedger = await scalar<number>(
      `WITH expected AS (
         SELECT s.receipt_no, s.doc_date AS created_at, i.sku,
                -i.qty AS qty_change, 'sale'::text AS kind, s.username
           FROM sales s
           JOIN sale_items i ON i.receipt_no = s.receipt_no
         UNION ALL
         SELECT s.receipt_no, s.voided_at, i.sku,
                i.qty, 'void_return'::text, s.voided_by
           FROM sales s
           JOIN sale_items i ON i.receipt_no = s.receipt_no
          WHERE s.status = 'Voided'
       )
       SELECT count(*)::int
         FROM expected e
         LEFT JOIN stock_movements m
           ON m.ref_id = e.receipt_no
          AND m.kind = e.kind
          AND m.sku = e.sku
          AND m.qty_change = e.qty_change
          AND m.username = e.username
          AND m.created_at = e.created_at
        WHERE m.id IS NULL`,
    );
    expect(missingSaleLedger).toBe(0);

    const movementCount = await scalar<number>(
      "SELECT count(*)::int FROM stock_movements",
    );
    // Verify each movement kind has a matching source-row count.
    // Edit movements (edit_return, edit_sale) are created by Phase 5 write
    // APIs and persist in the append-only ledger; they are valid additional
    // kinds not counted in the original seed-based formula.
    const stockInMovements = await scalar<number>(
      "SELECT count(*)::int FROM stock_movements WHERE kind = 'stock_in'"
    );
    expect(stockInMovements).toBe(
      await scalar<number>("SELECT count(*)::int FROM stock_in"),
    );
    const adjustmentMovements = await scalar<number>(
      "SELECT count(*)::int FROM stock_movements WHERE kind = 'adjustment'"
    );
    expect(adjustmentMovements).toBe(
      await scalar<number>("SELECT count(*)::int FROM stock_adjustments"),
    );
    const saleMovements = await scalar<number>(
      "SELECT count(*)::int FROM stock_movements WHERE kind = 'sale'"
    );
    expect(saleMovements).toBeGreaterThanOrEqual(
      await scalar<number>(
        `SELECT count(*)::int
           FROM sale_items i
           JOIN sales s ON s.receipt_no = i.receipt_no
          WHERE s.status <> 'Voided'`,
      ),
    );
    const voidReturnMovements = await scalar<number>(
      "SELECT count(*)::int FROM stock_movements WHERE kind = 'void_return'"
    );
    expect(voidReturnMovements).toBeGreaterThanOrEqual(
      await scalar<number>(
        `SELECT count(*)::int
           FROM sale_items i
           JOIN sales s ON s.receipt_no = i.receipt_no
          WHERE s.status = 'Voided'`,
      ),
    );
    // Total movements should be at least the seed-based expected count
    // (Phase 5 edit movements may add to the append-only ledger).
    expect(movementCount).toBeGreaterThanOrEqual(
      await scalar<number>(
        `SELECT (
           (SELECT count(*)::int FROM stock_in)
           + (SELECT count(*)::int FROM stock_adjustments)
           + (SELECT count(*)::int FROM sale_items)
           + (SELECT count(*)::int
                FROM sale_items i
                JOIN sales s ON s.receipt_no = i.receipt_no
               WHERE s.status = 'Voided')
         )::int`,
      ),
    );

    await expect(
      sql.query(
        `UPDATE stock_movements
            SET qty_change = qty_change
          WHERE id = (SELECT min(id) FROM stock_movements)`,
      ),
    ).rejects.toThrow(/append-only/i);

    await expect(
      sql.query(
        `INSERT INTO stock_movements (sku, qty_change, kind, ref_id, username)
         SELECT sku, -(on_hand + 1), 'adjustment', 'TEST-NEGATIVE', 'owner'
           FROM products
          ORDER BY sku
          LIMIT 1`,
      ),
    ).rejects.toThrow();
  });

  it("includes about six months of sales without future dates", async () => {
    const dateCheck = await rows<{
      no_future_dates: boolean;
      has_about_six_months: boolean;
    }>(
      `SELECT
         (max(doc_date) < now()) AS no_future_dates,
         ((max(doc_date AT TIME ZONE 'Asia/Manila')::date
           - min(doc_date AT TIME ZONE 'Asia/Manila')::date)
           BETWEEN 175 AND 190) AS has_about_six_months
       FROM sales`,
    );
    expect(dateCheck[0].no_future_dates).toBe(true);
    expect(dateCheck[0].has_about_six_months).toBe(true);
  });

  it("seeds invoices (including overdue), VAT lines, and voids with history", async () => {
    const invoices = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE doc_type = 'Invoice' AND status = 'Completed'`,
    );
    expect(invoices).toBeGreaterThan(10);

    const overdue = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE doc_type = 'Invoice'
          AND status = 'Completed'
          AND payment_status = 'Unpaid'
          AND due_date IS NOT NULL
          AND (due_date AT TIME ZONE 'Asia/Manila')::date
              < (now() AT TIME ZONE 'Asia/Manila')::date`,
    );
    expect(overdue).toBeGreaterThan(0);

    const notYetOverdue = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE doc_type = 'Invoice'
          AND status = 'Completed'
          AND payment_status = 'Unpaid'
          AND due_date IS NOT NULL
          AND (due_date AT TIME ZONE 'Asia/Manila')::date
              >= (now() AT TIME ZONE 'Asia/Manila')::date`,
    );
    expect(notYetOverdue).toBeGreaterThan(0);

    const badInvoices = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE doc_type = 'Invoice'
          AND status = 'Completed'
          AND (
            payment_method IS NOT NULL
            OR balance_due <> total
            OR payment_status NOT IN ('Paid', 'Unpaid')
            OR due_date IS NULL
            OR due_date < doc_date
            OR terms NOT IN ('Due on receipt', 'Net 7', 'Net 15', 'Net 30', 'Custom')
          )`,
    );
    expect(badInvoices).toBe(0);

    const badReceipts = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE doc_type = 'Sales Receipt'
          AND status = 'Completed'
          AND (
            payment_method IS NULL
            OR payment_method NOT IN ('Cash', 'GCash', 'Maya', 'Bank transfer')
            OR balance_due <> 0
            OR payment_status <> 'Paid'
          )`,
    );
    expect(badReceipts).toBe(0);

    const voided = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE status = 'Voided' AND payment_status = 'Voided'`,
    );
    expect(voided).toBeGreaterThanOrEqual(3);

    const badVoids = await scalar<number>(
      `SELECT count(*)::int
         FROM sales
        WHERE status = 'Voided'
          AND (
            voided_at IS NULL
            OR voided_by IS NULL
            OR void_reason IS NULL
            OR char_length(void_reason) NOT BETWEEN 3 AND 160
          )`,
    );
    expect(badVoids).toBe(0);

    const history = await rows<{
      receipt_no: string;
      action: string;
      has_sale: boolean;
      has_items: boolean;
      matches_sale: boolean;
    }>(
      `SELECT h.receipt_no,
              h.action,
              (h.before ? 'sale') AS has_sale,
              (jsonb_typeof(h.before -> 'items') = 'array') AS has_items,
              (h.receipt_no = s.receipt_no) AS matches_sale
         FROM receipt_history h
         JOIN sales s ON s.receipt_no = h.receipt_no
        WHERE h.action = 'void'`,
    );
    expect(history).toHaveLength(voided);
    expect(history.every((row) => row.has_sale && row.has_items && row.matches_sale)).toBe(true);

    const vatDocs = await scalar<number>(
      "SELECT count(*)::int FROM sales WHERE tax_mode = 'VAT'",
    );
    const vatLines = await scalar<number>(
      "SELECT count(*)::int FROM sale_items WHERE tax_code = 'VAT'",
    );
    expect(vatDocs).toBeGreaterThan(10);
    expect(vatLines).toBeGreaterThan(10);

    const badVatLines = await scalar<number>(
      `SELECT count(*)::int
         FROM sale_items i
         JOIN sales s ON s.receipt_no = i.receipt_no
        WHERE (i.tax_code = 'Exempt' AND i.tax_amount <> 0)
           OR (i.tax_code = 'VAT' AND s.tax_mode = 'VAT'
               AND i.tax_amount <> round(i.line_total * 0.12, 2))
           OR (s.tax_mode = 'Non-VAT' AND i.tax_amount <> 0)`,
    );
    expect(badVatLines).toBe(0);

    const badTotals = await scalar<number>(
      `SELECT count(*)::int
         FROM sales s
         JOIN LATERAL (
           SELECT COALESCE(SUM(line_total), 0) AS subtotal,
                  COALESCE(SUM(tax_amount), 0) AS tax_amount
             FROM sale_items i
            WHERE i.receipt_no = s.receipt_no
         ) x ON true
        WHERE s.subtotal <> x.subtotal
           OR s.tax_amount <> x.tax_amount
           OR s.total <> (s.subtotal - s.discount + s.tax_amount)
           OR s.discount < 0
           OR s.discount_value < 0`,
    );
    expect(badTotals).toBe(0);
  });
});
