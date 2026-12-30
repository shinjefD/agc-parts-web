import { assertDevBranch, getDb, type Db } from "../client.ts";
import { requireEnv } from "../env.ts";
import { buildDemoDataset } from "./generator.ts";

function quoteList(values: string[]): string {
  return values.join(", ");
}

async function insertBatches<T>(
  sql: Db,
  table: string,
  columns: string[],
  rows: T[],
  toParams: (row: T) => unknown[],
  castOverrides: Record<number, string> = {},
  batchSize = 250,
): Promise<void> {
  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const chunk = rows.slice(offset, offset + batchSize);
    const params: unknown[] = [];
    const tuples: string[] = [];
    for (const row of chunk) {
      const values = toParams(row);
      const placeholders = values.map((value, columnIndex) => {
        params.push(value);
        const cast = castOverrides[columnIndex]
          ? `::${castOverrides[columnIndex]}`
          : "";
        return `$${params.length}${cast}`;
      });
      tuples.push(`(${placeholders.join(", ")})`);
    }
    const text = `INSERT INTO ${table} (${quoteList(columns)}) VALUES ${tuples.join(", ")}`;
    await sql.query(text, params);
  }
}

function dateParam(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function validatePin(name: string, value: string): string {
  if (!/^\d{4,8}$/.test(value)) {
    throw new Error(`${name} must be 4 to 8 digits.`);
  }
  return value;
}

async function main(): Promise<void> {
  const adminPin = validatePin("SEED_ADMIN_PIN", requireEnv("SEED_ADMIN_PIN"));
  const encoderPin = validatePin(
    "SEED_ENCODER_PIN",
    requireEnv("SEED_ENCODER_PIN"),
  );
  if (adminPin === encoderPin) {
    throw new Error("SEED_ADMIN_PIN and SEED_ENCODER_PIN must be different.");
  }

  const sql = getDb();
  await assertDevBranch(sql);
  const reset = process.argv.includes("--reset");

  const existingTables = (await sql.query(
    `SELECT to_regclass('public.users') IS NOT NULL AS has_users,
            to_regclass('public.sales') IS NOT NULL AS has_sales`,
  )) as Array<{ has_users: boolean; has_sales: boolean }>;
  if (!existingTables[0]?.has_users || !existingTables[0]?.has_sales) {
    throw new Error("Schema not found. Run npm run db:migrate before seeding.");
  }

  const existingCounts = (await sql.query(
    `SELECT
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM products) AS products,
       (SELECT count(*)::int FROM sales) AS sales`,
  )) as Array<{ users: number; products: number; sales: number }>;
  const existing = existingCounts[0];
  if ((existing.users || existing.products || existing.sales) && !reset) {
    throw new Error(
      "Database already contains seed data. Run with --reset to rebuild the demo data.",
    );
  }

  if (reset) {
    await sql.query(
      `TRUNCATE TABLE
         idempotency,
         receipt_history,
         stock_movements,
         stock_adjustments,
         stock_in,
         sale_items,
         sales,
         sessions,
         customers,
         products,
         users
       RESTART IDENTITY CASCADE`,
    );
  }

  const dataset = buildDemoDataset(new Date());

  await sql.query(
    `INSERT INTO users (username, display_name, role, pin_hash, active)
     VALUES
       ($1, $2, $3, crypt($4, gen_salt('bf', 10)), true),
       ($5, $6, $7, crypt($8, gen_salt('bf', 10)), true)`,
    [
      "owner",
      "Owner",
      "admin",
      adminPin,
      "encoder",
      "Encoder",
      "encoder",
      encoderPin,
    ],
  );

  await insertBatches(
    sql,
    "products",
    [
      "sku",
      "name",
      "category",
      "brand",
      "models",
      "cost_price",
      "selling_price",
      "reorder_level",
      "active",
    ],
    dataset.products,
    (p) => [
      p.sku,
      p.name,
      p.category,
      p.brand,
      p.models,
      p.cost,
      p.price,
      p.reorder,
      p.active,
    ],
  );

  await insertBatches(
    sql,
    "customers",
    ["id", "name", "mobile", "address", "type", "created_at"],
    dataset.customers,
    (c) => [
      c.id,
      c.name,
      c.mobile,
      c.address,
      c.type,
      c.createdAt.toISOString(),
    ],
  );

  await insertBatches(
    sql,
    "sales",
    [
      "receipt_no",
      "created_at",
      "doc_date",
      "username",
      "customer_id",
      "doc_type",
      "doc_number",
      "due_date",
      "terms",
      "tax_mode",
      "discount_type",
      "discount_value",
      "discount",
      "subtotal",
      "tax_amount",
      "total",
      "balance_due",
      "payment_status",
      "payment_method",
      "status",
      "voided_at",
      "voided_by",
      "void_reason",
    ],
    dataset.sales,
    (s) => [
      s.receiptNo,
      s.createdAt.toISOString(),
      s.docDate.toISOString(),
      s.username,
      s.customerId,
      s.docType,
      s.docNumber,
      dateParam(s.dueDate),
      s.terms,
      s.taxMode,
      s.discountType,
      s.discountValue,
      s.discount,
      s.subtotal,
      s.taxAmount,
      s.total,
      s.balanceDue,
      s.paymentStatus,
      s.paymentMethod,
      s.status,
      dateParam(s.voidedAt),
      s.voidedBy,
      s.voidReason,
    ],
  );

  await insertBatches(
    sql,
    "sale_items",
    [
      "receipt_no",
      "line_no",
      "sku",
      "name",
      "description",
      "qty",
      "unit_price",
      "line_total",
      "tax_code",
      "tax_amount",
      "unit_cost",
    ],
    dataset.saleItems,
    (item) => [
      item.receiptNo,
      item.lineNo,
      item.sku,
      item.name,
      item.description,
      item.qty,
      item.unitPrice,
      item.lineTotal,
      item.taxCode,
      item.taxAmount,
      item.unitCost,
    ],
  );

  await insertBatches(
    sql,
    "stock_in",
    [
      "id",
      "created_at",
      "sku",
      "qty",
      "unit_cost",
      "supplier",
      "username",
    ],
    dataset.stockIns,
    (row) => [
      row.id,
      row.createdAt.toISOString(),
      row.sku,
      row.qty,
      row.unitCost,
      row.supplier,
      row.username,
    ],
  );

  await insertBatches(
    sql,
    "stock_adjustments",
    ["id", "created_at", "sku", "qty_change", "reason", "username"],
    dataset.stockAdjustments,
    (row) => [
      row.id,
      row.createdAt.toISOString(),
      row.sku,
      row.qtyChange,
      row.reason,
      row.username,
    ],
  );

  await insertBatches(
    sql,
    "stock_movements",
    ["created_at", "sku", "qty_change", "kind", "ref_id", "username"],
    dataset.movements,
    (row) => [
      row.createdAt.toISOString(),
      row.sku,
      row.qtyChange,
      row.kind,
      row.refId,
      row.username,
    ],
    {},
    200,
  );

  await insertBatches(
    sql,
    "receipt_history",
    ["receipt_no", "action", "edited_at", "edited_by", "reason", "before"],
    dataset.receiptHistory,
    (row) => [
      row.receiptNo,
      row.action,
      row.editedAt.toISOString(),
      row.editedBy,
      row.reason,
      JSON.stringify(row.before),
    ],
    { 5: "jsonb" },
  );

  await sql.query("SELECT setval('receipt_no_seq', $1, false)", [
    1001 + dataset.sales.length,
  ]);
  await sql.query("SELECT setval('stock_in_seq', $1, false)", [
    1001 + dataset.stockIns.length,
  ]);
  await sql.query("SELECT setval('stock_adjustment_seq', $1, false)", [
    1001 + dataset.stockAdjustments.length,
  ]);
  await sql.query("SELECT setval('customer_seq', $1, false)", [
    dataset.customers.length,
  ]);

  const checks = (await sql.query(
    `SELECT
       (SELECT count(*)::int FROM products) AS products,
       (SELECT count(*)::int FROM customers) AS customers,
       (SELECT count(*)::int FROM sales) AS sales,
       (SELECT count(*)::int FROM sale_items) AS sale_items,
       (SELECT count(*)::int FROM stock_in) AS stock_in,
       (SELECT count(*)::int FROM stock_adjustments) AS stock_adjustments,
       (SELECT count(*)::int FROM stock_movements) AS stock_movements,
       (SELECT count(*)::int FROM receipt_history) AS receipt_history,
       (SELECT count(*)::int FROM products WHERE on_hand < 0) AS negative_stock,
       (SELECT count(*)::int
          FROM products p
          LEFT JOIN (
            SELECT sku, SUM(qty_change)::int AS qty
              FROM stock_movements
             GROUP BY sku
          ) m ON m.sku = p.sku
         WHERE p.on_hand <> COALESCE(m.qty, 0)) AS ledger_mismatches`,
  )) as Array<Record<string, number>>;
  const result = checks[0];

  if (
    result.products !== 4200 ||
    result.customers !== 501 ||
    result.sales < 1000 ||
    result.negative_stock !== 0 ||
    result.ledger_mismatches !== 0
  ) {
    throw new Error(`Seed verification failed: ${JSON.stringify(result)}`);
  }

  console.log(
    JSON.stringify(
      {
        complete: true,
        ...result,
        summary: dataset.summary,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
