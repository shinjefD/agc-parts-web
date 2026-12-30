import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertDevBranch, getDb, type Db } from "../db/client.ts";
import { requireEnv } from "../db/env.ts";
import { app } from "../src/worker/app.ts";

const ORIGIN = "http://localhost";
const FIXTURE_CUSTOMER = "CUST-9901";
const FIXTURE_RECEIPT_PREFIX = "AGC-990";
const FIXTURE_STOCK_ID = "IN-999999";

let sql: Db;
let env: { DATABASE_URL: string };
let adminToken: string;
let encoderToken: string;
let activeProduct: { sku: string; name: string };
let inactiveProduct: { sku: string; name: string };

async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await sql.query(text, params)) as unknown as T[];
}

async function scalar<T>(text: string, params: unknown[] = []): Promise<T> {
  const rows = await query<Record<string, T>>(text, params);
  const first = rows[0];
  if (!first) throw new Error("Query returned no rows");
  return Object.values(first)[0]!;
}

async function call(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {},
): Promise<Response> {
  const headers = new Headers({ Origin: ORIGIN });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.cookie) headers.set("Cookie", options.cookie);
  const init: RequestInit = { method: options.method ?? "GET", headers };
  if (options.body !== undefined) init.body = JSON.stringify(options.body);
  return app.request(`${ORIGIN}${path}`, init, env);
}

async function login(username: string, pin: string): Promise<string> {
  const response = await call("/api/auth/login", {
    method: "POST",
    body: { username, pin },
  });
  expect(response.status).toBe(200);
  const header = response.headers.get("set-cookie") ?? "";
  const match = /agc_session=([^;]+)/.exec(header);
  if (!match?.[1]) throw new Error(`No session cookie: ${header}`);
  return `agc_session=${match[1]}`;
}

async function getJson<T = any>(
  path: string,
  cookie?: string,
): Promise<{ status: number; body: T; response: Response }> {
  const response = await call(path, cookie ? { cookie } : {});
  const body = (await response.json()) as T;
  return { status: response.status, body, response };
}

async function cleanupFixtures(): Promise<void> {
  await query("DELETE FROM stock_in WHERE id = $1", [FIXTURE_STOCK_ID]);
  await query("DELETE FROM sales WHERE receipt_no LIKE $1", [
    `${FIXTURE_RECEIPT_PREFIX}%`,
  ]);
  await query("DELETE FROM customers WHERE id = $1", [FIXTURE_CUSTOMER]);
}

function round2(value: number): number {
  return Math.round((value + Math.sign(value) * 1e-9) * 100) / 100;
}

function expectedDelta(
  current: number,
  previous: number,
  minimumBaseline: number,
): number | null {
  if (previous <= 0 || previous < minimumBaseline) return null;
  const pct = ((current - previous) / previous) * 100;
  if (Math.abs(pct) > 500) return null;
  return pct;
}

beforeAll(async () => {
  sql = getDb();
  await assertDevBranch(sql);
  env = { DATABASE_URL: requireEnv("DATABASE_URL") };
  await cleanupFixtures();
  await query("DELETE FROM sessions");

  const inactive = await query<{ sku: string; name: string }>(
    `SELECT sku, name
       FROM products
      WHERE NOT active
      ORDER BY sku
      LIMIT 1`,
  );
  const active = await query<{ sku: string; name: string }>(
    `SELECT sku, name
       FROM products
      WHERE active
      ORDER BY sku
      LIMIT 1`,
  );
  if (!inactive[0] || !active[0]) {
    throw new Error("Seed data is missing active or inactive products.");
  }
  inactiveProduct = inactive[0];
  activeProduct = active[0];

  await query(
    `INSERT INTO customers (id, name, mobile, address, type, created_at)
     VALUES ($1, 'Phase Four Fixture', '0900-000-9901', 'Fixture address', 'reseller', '2024-05-01 00:00:00+00')`,
    [FIXTURE_CUSTOMER],
  );

  await query(
    `INSERT INTO sales (
       receipt_no, created_at, doc_date, username, customer_id, doc_type,
       doc_number, due_date, terms, tax_mode, discount_type, discount_value,
       discount, subtotal, tax_amount, total, balance_due, payment_status,
       payment_method, status, voided_at, voided_by, void_reason
     ) VALUES
       ('AGC-990001', '2024-06-17 01:00:00+00', '2024-06-14 16:30:00+00',
        'owner', $1, 'Sales Receipt', 'PH4-9', NULL, 'Due on receipt',
        'Non-VAT', 'amount', 0, 0, 100, 0, 100, 0, 'Paid', 'Cash',
        'Completed', NULL, NULL, NULL),
       ('AGC-990002', '2024-06-17 00:30:00+00', '2024-06-16 23:30:00+00',
        'owner', $1, 'Invoice', 'PH4-10', '2024-06-18 16:00:00+00', 'Net 7',
        'VAT', 'amount', 0, 0, 250, 30, 280, 280, 'Unpaid', NULL,
        'Completed', NULL, NULL, NULL),
       ('AGC-990003', '2024-06-18 03:00:00+00', '2024-06-18 03:00:00+00',
        'owner', $1, 'Invoice', 'PH4-11', '2024-06-20 16:00:00+00', 'Net 15',
        'Non-VAT', 'amount', 0, 0, 300, 0, 300, 300, 'Voided', NULL,
        'Voided', '2024-06-19 01:00:00+00', 'owner', 'Fixture void reason')`,
    [FIXTURE_CUSTOMER],
  );

  await query(
    `INSERT INTO sale_items (
       receipt_no, line_no, sku, name, description, qty, unit_price,
       line_total, tax_code, tax_amount, unit_cost
     ) VALUES
       ('AGC-990001', 1, $1, $2, $2, 2, 50, 100, 'VAT', 0, 30),
       ('AGC-990002', 1, $1, $2, $2, 1, 250, 250, 'VAT', 30, 150),
       ('AGC-990003', 1, $1, $2, $2, 3, 100, 300, 'Exempt', 0, 60)`,
    [activeProduct.sku, activeProduct.name],
  );

  // 102 older receipts so the history has 105 rows and must return the latest 100.
  await query(
    `INSERT INTO sales (
       receipt_no, created_at, doc_date, username, customer_id, doc_type,
       doc_number, due_date, terms, tax_mode, discount_type, discount_value,
       discount, subtotal, tax_amount, total, balance_due, payment_status,
       payment_method, status, voided_at, voided_by, void_reason
     )
     SELECT format('AGC-%s', 990100 + g),
            timestamptz '2024-05-01 02:00:00+00' + (g || ' minutes')::interval,
            timestamptz '2024-05-01 02:00:00+00' + (g || ' minutes')::interval,
            'owner', $1, 'Sales Receipt', 'PH4-M' || g, NULL,
            'Due on receipt', 'Non-VAT', 'amount', 0, 0, 10, 0, 10, 0,
            'Paid', 'Cash', 'Completed', NULL, NULL, NULL
       FROM generate_series(1, 102) g`,
    [FIXTURE_CUSTOMER],
  );
  await query(
    `INSERT INTO sale_items (
       receipt_no, line_no, sku, name, description, qty, unit_price,
       line_total, tax_code, tax_amount, unit_cost
     )
     SELECT format('AGC-%s', 990100 + g), 1, $1, $2, $2, 1, 10, 10,
            'VAT', 0, 5
       FROM generate_series(1, 102) g`,
    [activeProduct.sku, activeProduct.name],
  );

  adminToken = await login("owner", requireEnv("SEED_ADMIN_PIN"));
  encoderToken = await login("encoder", requireEnv("SEED_ENCODER_PIN"));
});

afterAll(async () => {
  await cleanupFixtures();
  await query("DELETE FROM sessions");
});

describe("Phase 4 read API access control", () => {
  it("rejects unauthenticated read requests with 401", async () => {
    const paths = [
      "/api/products",
      "/api/customers",
      "/api/customers/WALK-IN/history",
      "/api/sales",
      "/api/sales/AGC-1001",
      "/api/stock/movements",
      "/api/dashboard",
    ];
    for (const path of paths) {
      const { status, body } = await getJson(path);
      expect(status, path).toBe(401);
      expect(body).toEqual({ error: "Sign in again." });
    }
  });

  it("blocks encoder access to admin-only read routes", async () => {
    const paths = [
      "/api/customers/WALK-IN/history",
      "/api/sales",
      "/api/sales/AGC-1001",
      "/api/dashboard",
    ];
    for (const path of paths) {
      const { status, body } = await getJson(path, encoderToken);
      expect(status, path).toBe(403);
      expect(body).toEqual({ error: "You do not have access to that." });
    }
  });

  it("sets Cache-Control: no-store on read responses", async () => {
    const response = await call("/api/products?pageSize=1", {
      cookie: adminToken,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});

describe("Phase 4 GET /api/products", () => {
  it("hides inactive parts, cost and restricted sorts from encoders", async () => {
    const activeCount = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active",
    );
    const defaultPage = await getJson(
      "/api/products?pageSize=50",
      encoderToken,
    );
    expect(defaultPage.status).toBe(200);
    expect(defaultPage.body.total).toBe(activeCount);
    expect(defaultPage.body.rows).toHaveLength(50);
    for (const row of defaultPage.body.rows) {
      expect(Object.keys(row).sort()).toEqual([
        "active",
        "brand",
        "category",
        "models",
        "name",
        "quantity",
        "reorderLevel",
        "sellingPrice",
        "sku",
      ]);
      expect(row.active).toBe(true);
    }
    const raw = JSON.stringify(defaultPage.body);
    expect(raw).not.toContain("costPrice");
    expect(raw).not.toContain('"margin"');

    for (const sort of [
      "sortBy=costPrice&sortDir=asc",
      "sortBy=costPrice&sortDir=desc",
      "sortBy=margin&sortDir=desc",
    ]) {
      const sorted = await getJson(
        `/api/products?pageSize=50&${sort}`,
        encoderToken,
      );
      expect(sorted.status).toBe(200);
      expect(sorted.body.rows.map((r: any) => r.sku)).toEqual(
        defaultPage.body.rows.map((r: any) => r.sku),
      );
    }

    const inactiveSearch = await getJson(
      `/api/products?query=${encodeURIComponent(inactiveProduct.sku)}`,
      encoderToken,
    );
    expect(inactiveSearch.body.total).toBe(0);

    const activeOnly = await getJson(
      "/api/products?activeOnly=1&pageSize=50",
      encoderToken,
    );
    expect(activeOnly.body.total).toBe(activeCount);
  });

  it("returns cost and inactive products to admins with filters, facets and sorting", async () => {
    const all = await getJson("/api/products?pageSize=30", adminToken);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(4200);
    expect(all.body.rows).toHaveLength(30);
    for (const row of all.body.rows) {
      expect(typeof row.costPrice).toBe("number");
    }

    const inactive = await getJson(
      `/api/products?query=${encodeURIComponent(inactiveProduct.sku)}`,
      adminToken,
    );
    expect(inactive.body.total).toBe(1);
    expect(inactive.body.rows[0]).toMatchObject({
      sku: inactiveProduct.sku,
      name: inactiveProduct.name,
      active: false,
    });

    const activeCount = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active",
    );
    const activeOnly = await getJson(
      "/api/products?activeOnly=true&pageSize=50",
      adminToken,
    );
    expect(activeOnly.body.total).toBe(activeCount);
    expect(activeOnly.body.rows.every((r: any) => r.active)).toBe(true);

    const expectedOut = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active AND on_hand <= 0",
    );
    const out = await getJson(
      "/api/products?stock=out&pageSize=50",
      encoderToken,
    );
    expect(out.body.total).toBe(expectedOut);
    expect(out.body.rows.every((r: any) => r.quantity <= 0)).toBe(true);

    const expectedAttention = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active AND on_hand <= reorder_level",
    );
    const attention = await getJson(
      "/api/products?stock=attention&pageSize=50",
      encoderToken,
    );
    expect(attention.body.total).toBe(expectedAttention);

    const expectedAvailable = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active AND on_hand > reorder_level",
    );
    const available = await getJson(
      "/api/products?stock=available&pageSize=50",
      encoderToken,
    );
    expect(available.body.total).toBe(expectedAvailable);

    const categoryCount = await scalar<number>(
      "SELECT count(*)::int FROM products WHERE active AND category = 'Bearings'",
    );
    const bearings = await getJson(
      "/api/products?category=Bearings&pageSize=50",
      encoderToken,
    );
    expect(bearings.body.total).toBe(categoryCount);
    expect(
      bearings.body.rows.every((r: any) => r.category === "Bearings"),
    ).toBe(true);

    const brands = new Set(
      (
        await query<{ brand: string }>(
          "SELECT DISTINCT brand FROM products WHERE active AND brand = 'MotoPro'",
        )
      ).map((r) => r.brand),
    );
    const motoPro = await getJson(
      "/api/products?brand=MotoPro&pageSize=50",
      encoderToken,
    );
    expect(motoPro.body.total).toBeGreaterThan(0);
    for (const row of motoPro.body.rows) {
      expect(brands.has(row.brand)).toBe(true);
    }

    const expectedSearch = await scalar<number>(
      `SELECT count(*)::int
         FROM products
        WHERE active
          AND (name ILIKE '%oil%' OR sku ILIKE '%oil%'
            OR category ILIKE '%oil%' OR brand ILIKE '%oil%'
            OR models ILIKE '%oil%')`,
    );
    const search = await getJson(
      "/api/products?query=oil&pageSize=50",
      encoderToken,
    );
    expect(search.body.total).toBe(expectedSearch);

    const sqlish = await getJson(
      `/api/products?query=${encodeURIComponent("' OR 1=1 --")}`,
      encoderToken,
    );
    expect(sqlish.body.total).toBe(0);
    const wildcard = await getJson(
      `/api/products?query=${encodeURIComponent("%")}`,
      encoderToken,
    );
    expect(wildcard.body.total).toBe(0);

    const activeCategories = (
      await query<{ category: string }>(
        "SELECT DISTINCT category FROM products WHERE active",
      )
    ).map((r) => r.category);
    expect(new Set(search.body.categories)).toEqual(new Set(activeCategories));
    const activeBrands = (
      await query<{ brand: string }>(
        "SELECT DISTINCT brand FROM products WHERE active",
      )
    ).map((r) => r.brand);
    expect(new Set(search.body.brands)).toEqual(new Set(activeBrands));
    expect(search.body.categories).toHaveLength(activeCategories.length);
    expect(search.body.brands).toHaveLength(activeBrands.length);

    const quantityDesc = await getJson(
      "/api/products?sortBy=quantity&sortDir=desc&pageSize=50",
      adminToken,
    );
    for (let i = 1; i < quantityDesc.body.rows.length; i++) {
      expect(quantityDesc.body.rows[i - 1].quantity).toBeGreaterThanOrEqual(
        quantityDesc.body.rows[i].quantity,
      );
    }
    const quantityAlias = await getJson(
      "/api/products?sort=quantity:desc&pageSize=50",
      adminToken,
    );
    expect(quantityAlias.body.rows.map((r: any) => r.sku)).toEqual(
      quantityDesc.body.rows.map((r: any) => r.sku),
    );

    const priceAsc = await getJson(
      "/api/products?sortBy=sellingPrice&sortDir=asc&pageSize=50",
      adminToken,
    );
    for (let i = 1; i < priceAsc.body.rows.length; i++) {
      expect(priceAsc.body.rows[i - 1].sellingPrice).toBeLessThanOrEqual(
        priceAsc.body.rows[i].sellingPrice,
      );
    }

    const pagination = await getJson(
      "/api/products?page=99999&pageSize=50",
      adminToken,
    );
    expect(pagination.body.page).toBe(pagination.body.pageCount);
    expect(pagination.body.rows.length).toBeGreaterThan(0);

    const badFilter = await getJson(
      "/api/products?stock=invalid",
      encoderToken,
    );
    expect(badFilter.status).toBe(400);
  });
});

describe("Phase 4 /api/customers and history", () => {
  it("returns basic customer rows to encoders and ignores stat sorts", async () => {
    const defaultPage = await getJson("/api/customers?pageSize=50", encoderToken);
    expect(defaultPage.status).toBe(200);
    expect(defaultPage.body.rows[0].customerId).toBe("WALK-IN");
    for (const row of defaultPage.body.rows) {
      expect(Object.keys(row).sort()).toEqual([
        "address",
        "customerId",
        "dateAdded",
        "mobile",
        "name",
        "type",
      ]);
    }
    const raw = JSON.stringify(defaultPage.body);
    expect(raw).not.toMatch(
      /receiptCount|totalSpent|arBalance|lastPurchase/,
    );

    for (const sort of [
      "sortBy=spent&sortDir=desc",
      "sortBy=receipts&sortDir=desc",
      "sortBy=arBalance&sortDir=desc",
      "sortBy=lastPurchase&sortDir=desc",
    ]) {
      const sorted = await getJson(
        `/api/customers?pageSize=50&${sort}`,
        encoderToken,
      );
      expect(sorted.body.rows.map((r: any) => r.customerId)).toEqual(
        defaultPage.body.rows.map((r: any) => r.customerId),
      );
    }
  });

  it("returns admin stats, filters, and role-appropriate search behavior", async () => {
    const adminPage = await getJson("/api/customers?pageSize=50", adminToken);
    expect(adminPage.status).toBe(200);
    expect(adminPage.body.rows[0].customerId).toBe("WALK-IN");
    for (const row of adminPage.body.rows) {
      expect(typeof row.receiptCount).toBe("number");
      expect(typeof row.totalSpent).toBe("number");
      expect(typeof row.arBalance).toBe("number");
      expect(typeof row.lastPurchase).toBe("string");
    }

    const spentDesc = await getJson(
      "/api/customers?sortBy=spent&sortDir=desc&pageSize=50",
      adminToken,
    );
    for (let i = 1; i < spentDesc.body.rows.length; i++) {
      expect(spentDesc.body.rows[i - 1].totalSpent).toBeGreaterThanOrEqual(
        spentDesc.body.rows[i].totalSpent,
      );
    }

    const fixtureRows = await getJson(
      `/api/customers?query=${FIXTURE_CUSTOMER}`,
      adminToken,
    );
    expect(fixtureRows.body.total).toBe(1);
    expect(fixtureRows.body.rows[0]).toEqual({
      customerId: FIXTURE_CUSTOMER,
      name: "Phase Four Fixture",
      mobile: "0900-000-9901",
      address: "Fixture address",
      type: "reseller",
      dateAdded: "01 May 2024, 08:00 AM",
      receiptCount: 104,
      totalSpent: 1400,
      arBalance: 280,
      lastPurchase: "17 Jun 2024, 07:30 AM",
    });

    const hideWalkIn = await getJson(
      "/api/customers?hideWalkIn=1&pageSize=30",
      encoderToken,
    );
    expect(
      hideWalkIn.body.rows.some((r: any) => r.customerId === "WALK-IN"),
    ).toBe(false);
    const nonWalkInTotal = await scalar<number>(
      "SELECT count(*)::int FROM customers WHERE id <> 'WALK-IN'",
    );
    expect(hideWalkIn.body.total).toBe(nonWalkInTotal);

    const mechanics = await getJson(
      "/api/customers?type=mechanic&pageSize=50",
      encoderToken,
    );
    expect(mechanics.body.total).toBeGreaterThan(0);
    expect(mechanics.body.rows.every((r: any) => r.type === "mechanic")).toBe(
      true,
    );

    const sqlish = await getJson(
      `/api/customers?query=${encodeURIComponent("' OR 1=1 --")}`,
      adminToken,
    );
    expect(sqlish.body.total).toBe(0);
    const wildcard = await getJson(
      `/api/customers?query=${encodeURIComponent("%")}`,
      adminToken,
    );
    expect(wildcard.body.total).toBe(0);

    const badType = await getJson("/api/customers?type=other", adminToken);
    expect(badType.status).toBe(400);
  });

  it("returns the latest 100 admin history rows with void metadata and summary", async () => {
    const response = await getJson(
      `/api/customers/${FIXTURE_CUSTOMER}/history`,
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.customer).toMatchObject({
      customerId: FIXTURE_CUSTOMER,
      name: "Phase Four Fixture",
    });
    expect(response.body.receiptCount).toBe(104);
    expect(response.body.totalSpent).toBe(1400);
    expect(response.body.totalReceiptsShown).toBe(100);
    expect(response.body.totalReceiptsAll).toBe(105);
    expect(response.body.receipts).toHaveLength(100);
    expect(response.body.receipts[0].receiptNo).toBe("AGC-990003");
    expect(response.body.receipts[0]).toMatchObject({
      status: "Voided",
      paymentStatus: "Voided",
      voidedBy: "owner",
      voidReason: "Fixture void reason",
      voidedAt: "19 Jun 2024, 09:00 AM",
      dateKey: "2024-06-18",
      docType: "Invoice",
      docNumber: "PH4-11",
      dueDate: "21 Jun 2024, 12:00 AM",
      dueDateKey: "2024-06-21",
      total: 300,
      balanceDue: 300,
      units: 3,
    });
    expect(response.body.receipts[0].items).toEqual([
      {
        sku: activeProduct.sku,
        name: activeProduct.name,
        quantity: 3,
        unitPrice: 100,
        lineTotal: 300,
      },
    ]);

    const invoice = response.body.receipts[1];
    expect(invoice).toMatchObject({
      receiptNo: "AGC-990002",
      date: "17 Jun 2024, 07:30 AM",
      dateKey: "2024-06-17",
      docType: "Invoice",
      docNumber: "PH4-10",
      terms: "Net 7",
      paymentMethod: "",
      status: "Completed",
      total: 280,
      balanceDue: 280,
      paymentStatus: "Unpaid",
      voidedAt: "",
      voidedBy: "",
      voidReason: "",
      units: 1,
    });
    expect(invoice.items).toEqual([
      {
        sku: activeProduct.sku,
        name: activeProduct.name,
        quantity: 1,
        unitPrice: 250,
        lineTotal: 250,
      },
    ]);

    expect(response.body.receipts[99].receiptNo).toBe("AGC-990106");
    expect(
      response.body.receipts.every(
        (r: any) => Array.isArray(r.items) && r.items.length > 0,
      ),
    ).toBe(true);

    const walkIn = await getJson(
      "/api/customers/walk-in/history",
      adminToken,
    );
    expect(walkIn.status).toBe(200);
    expect(walkIn.body.customer.customerId).toBe("WALK-IN");

    const missing = await getJson(
      "/api/customers/CUST-999999/history",
      adminToken,
    );
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "Customer not found." });
    const invalid = await getJson("/api/customers/CUST-bad/history", adminToken);
    expect(invalid.status).toBe(400);
  });
});

describe("Phase 4 GET /api/sales and /api/sales/:receiptNo", () => {
  const range = "fromDate=2024-06-15&toDate=2024-06-18";

  it("filters and summarizes fixture receipts using doc_date", async () => {
    const list = await getJson(`/api/sales?${range}&pageSize=50`, adminToken);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(3);
    expect(list.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990003",
      "AGC-990001",
      "AGC-990002",
    ]);
    expect(list.body.summary).toEqual({
      totalCount: 3,
      openCount: 1,
      overdueCount: 1,
      paidCount: 1,
      voidedCount: 1,
      balanceDueTotal: 280,
      netTotal: 380,
      voidedTotal: 300,
    });

    const rowsByReceipt = new Map<string, any>(
      list.body.rows.map((r: any) => [r.receiptNo, r]),
    );
    expect(rowsByReceipt.get("AGC-990001")).toMatchObject({
      date: "17 Jun 2024, 09:00 AM",
      dateKey: "2024-06-17",
      docDate: "15 Jun 2024, 12:30 AM",
      docDateKey: "2024-06-15",
      docType: "Sales Receipt",
      docNumber: "PH4-9",
      paymentMethod: "Cash",
      paymentStatus: "Paid",
      total: 100,
      balanceDue: 0,
      dueDate: "",
      dueDateKey: "",
      units: 2,
      itemCount: 1,
    });
    expect(rowsByReceipt.get("AGC-990002")).toMatchObject({
      date: "17 Jun 2024, 08:30 AM",
      dateKey: "2024-06-17",
      docDate: "17 Jun 2024, 07:30 AM",
      docDateKey: "2024-06-17",
      docType: "Invoice",
      docNumber: "PH4-10",
      paymentMethod: "",
      paymentStatus: "Unpaid",
      taxMode: "VAT",
      taxAmount: 30,
      total: 280,
      balanceDue: 280,
      dueDate: "19 Jun 2024, 12:00 AM",
      dueDateKey: "2024-06-19",
      terms: "Net 7",
      customerMobile: "0900-000-9901",
      customerType: "reseller",
    });

    const onlyDoc15 = await getJson(
      "/api/sales?fromDate=2024-06-15&toDate=2024-06-15",
      adminToken,
    );
    expect(onlyDoc15.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990001",
    ]);

    const onlyDoc17 = await getJson(
      "/api/sales?fromDate=2024-06-17&toDate=2024-06-17",
      adminToken,
    );
    expect(onlyDoc17.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990002",
    ]);
  });

  it("supports filters, alias parameters, sorting and summaries", async () => {
    const invoices = await getJson(
      `/api/sales?${range}&docType=Invoice&pageSize=50`,
      adminToken,
    );
    expect(invoices.body.total).toBe(2);
    expect(invoices.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990003",
      "AGC-990002",
    ]);
    expect(invoices.body.summary).toEqual({
      totalCount: 2,
      openCount: 1,
      overdueCount: 1,
      paidCount: 0,
      voidedCount: 1,
      balanceDueTotal: 280,
      netTotal: 280,
      voidedTotal: 300,
    });

    const receiptsOnly = await getJson(
      `/api/sales?${range}&docType=receipt`,
      adminToken,
    );
    expect(receiptsOnly.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990001",
    ]);

    const voided = await getJson(
      `/api/sales?${range}&status=voided`,
      adminToken,
    );
    expect(voided.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990003",
    ]);

    const overdue = await getJson(
      `/api/sales?${range}&paymentStatus=overdue`,
      adminToken,
    );
    expect(overdue.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990002",
    ]);

    const paid = await getJson(
      `/api/sales?${range}&paymentStatus=paid`,
      adminToken,
    );
    expect(paid.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990001",
    ]);

    const cash = await getJson(`/api/sales?${range}&payment=Cash`, adminToken);
    expect(cash.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990001",
    ]);

    const searchAlias = await getJson(
      "/api/sales?query=PH4-10&dateFrom=2024-06-15&dateTo=2024-06-18",
      adminToken,
    );
    expect(searchAlias.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990002",
    ]);

    const docAsc = await getJson(
      `/api/sales?${range}&sortBy=doc&sortDir=asc&pageSize=50`,
      adminToken,
    );
    expect(docAsc.body.rows.map((r: any) => r.docNumber)).toEqual([
      "PH4-9",
      "PH4-10",
      "PH4-11",
    ]);

    const receiptAsc = await getJson(
      `/api/sales?${range}&sortBy=receipt&sortDir=asc&pageSize=50`,
      adminToken,
    );
    expect(receiptAsc.body.rows.map((r: any) => r.receiptNo)).toEqual([
      "AGC-990001",
      "AGC-990002",
      "AGC-990003",
    ]);

    const receiptDesc = await getJson(
      "/api/sales?sortBy=receipt&sortDir=desc&pageSize=50",
      adminToken,
    );
    const numbers = receiptDesc.body.rows.map((r: any) =>
      Number(r.receiptNo.slice(4)),
    );
    for (let i = 1; i < numbers.length; i++) {
      expect(numbers[i - 1]).toBeGreaterThan(numbers[i]);
    }

    const totalDesc = await getJson(
      "/api/sales?sortBy=total&sortDir=desc&pageSize=50",
      adminToken,
    );
    for (let i = 1; i < totalDesc.body.rows.length; i++) {
      expect(totalDesc.body.rows[i - 1].total).toBeGreaterThanOrEqual(
        totalDesc.body.rows[i].total,
      );
    }

    const pagination = await getJson(
      "/api/sales?page=99999&pageSize=50",
      adminToken,
    );
    expect(pagination.body.page).toBe(pagination.body.pageCount);
    expect(pagination.body.rows.length).toBeGreaterThan(0);

    for (const badPath of [
      "/api/sales?fromDate=2024-02-30",
      "/api/sales?fromDate=2024-06-18&toDate=2024-06-15",
      "/api/sales?status=other",
      "/api/sales?payment=Bogus",
      "/api/sales?docType=Other",
      "/api/sales?paymentStatus=weird",
    ]) {
      const bad = await getJson(badPath, adminToken);
      expect(bad.status, badPath).toBe(400);
    }
  });

  it("returns receipt details with line items, Manila labels and 400/404 errors", async () => {
    const detail = await getJson("/api/sales/AGC-990002", adminToken);
    expect(detail.status).toBe(200);
    expect(detail.body).toEqual({
      receiptNo: "AGC-990002",
      userName: "owner",
      date: "17 Jun 2024, 08:30 AM",
      dateKey: "2024-06-17",
      customerId: FIXTURE_CUSTOMER,
      customerName: "Phase Four Fixture",
      customerMobile: "0900-000-9901",
      customerType: "reseller",
      subtotal: 250,
      discount: 0,
      discountType: "amount",
      discountValue: 0,
      total: 280,
      status: "Completed",
      docType: "Invoice",
      docNumber: "PH4-10",
      docDate: "17 Jun 2024, 07:30 AM",
      docDateKey: "2024-06-17",
      dueDate: "19 Jun 2024, 12:00 AM",
      dueDateKey: "2024-06-19",
      terms: "Net 7",
      taxMode: "VAT",
      taxAmount: 30,
      balanceDue: 280,
      paymentStatus: "Unpaid",
      paymentMethod: "",
      voidedAt: "",
      voidedBy: "",
      voidReason: "",
      items: [
        {
          sku: activeProduct.sku,
          name: activeProduct.name,
          description: activeProduct.name,
          quantity: 1,
          unitPrice: 250,
          lineTotal: 250,
          taxCode: "VAT",
          taxAmount: 30,
        },
      ],
    });

    const missing = await getJson("/api/sales/AGC-999999", adminToken);
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "Receipt not found." });
    const invalid = await getJson("/api/sales/BAD-1", adminToken);
    expect(invalid.status).toBe(400);
  });
});

describe("Phase 4 GET /api/stock/movements", () => {
  it("returns the newest 80 deliveries and adjustments with encoder-safe names", async () => {
    await query("DELETE FROM stock_in WHERE id = $1", [FIXTURE_STOCK_ID]);
    try {
      await query(
        `INSERT INTO stock_in (id, created_at, sku, qty, unit_cost, supplier, username)
         VALUES ($1, now() + interval '1 day', $2, 1, 5, 'PH4 Supplier', 'owner')`,
        [FIXTURE_STOCK_ID, inactiveProduct.sku],
      );

      const admin = await getJson("/api/stock/movements", adminToken);
      expect(admin.status).toBe(200);
      expect(admin.response.headers.get("cache-control")).toContain("no-store");
      expect(admin.body.movements).toHaveLength(80);
      expect(admin.body.movements[0]).toMatchObject({
        id: FIXTURE_STOCK_ID,
        sku: inactiveProduct.sku,
        name: inactiveProduct.name,
        type: "Delivery",
        quantity: 1,
        detail: "PH4 Supplier",
        userName: "owner",
      });
      expect(admin.body.movements[0].date).toMatch(
        /^\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} (AM|PM)$/,
      );
      expect(admin.body.movements[0].dateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const row of admin.body.movements) {
        expect(["Delivery", "Adjustment"]).toContain(row.type);
      }
      for (let i = 1; i < admin.body.movements.length; i++) {
        expect(admin.body.movements[i - 1].dateKey >= admin.body.movements[i].dateKey).toBe(
          true,
        );
      }

      const encoder = await getJson("/api/stock/movements", encoderToken);
      expect(encoder.status).toBe(200);
      expect(encoder.body.movements).toHaveLength(80);
      expect(encoder.body.movements[0]).toMatchObject({
        id: FIXTURE_STOCK_ID,
        sku: inactiveProduct.sku,
        name: "Unknown part",
        type: "Delivery",
        quantity: 1,
      });
      expect(Object.keys(encoder.body.movements[0]).sort()).toEqual([
        "date",
        "dateKey",
        "detail",
        "id",
        "name",
        "quantity",
        "sku",
        "type",
        "userName",
      ]);
      expect(JSON.stringify(encoder.body)).not.toMatch(/costPrice|unitCost/);
    } finally {
      await query("DELETE FROM stock_in WHERE id = $1", [FIXTURE_STOCK_ID]);
    }
  });
});

describe("Phase 4 GET /api/dashboard", () => {
  it("computes counts, trend, inventory, mix, AR, alerts and recents in SQL", async () => {
    const response = await getJson("/api/dashboard", adminToken);
    expect(response.status).toBe(200);
    expect(response.response.headers.get("cache-control")).toContain("no-store");
    const body = response.body;

    const counts = (
      await query<{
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
      }>(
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
           round(COALESCE((SELECT sum(on_hand::numeric * selling_price)
             FROM products WHERE active), 0), 2)::float8 AS inventory_retail_value,
           COALESCE((SELECT sum(on_hand) FROM products WHERE active), 0)::int
             AS inventory_units,
           round(COALESCE((SELECT sum(GREATEST(1, reorder_level - on_hand) * selling_price)
             FROM products WHERE active AND on_hand <= reorder_level), 0), 2)::float8
             AS reorder_exposure_value,
           round(COALESCE((SELECT sum(on_hand * GREATEST(0, selling_price - cost_price))
             FROM products WHERE active), 0), 2)::float8 AS potential_margin_value`,
      )
    )[0]!;

    expect(body).toMatchObject({
      products: counts.products,
      activeProducts: counts.active_products,
      customers: counts.customers,
      sales: counts.sales,
      completedSales: counts.completed_sales,
      stockIns: counts.stock_ins,
      adjustmentsCount: counts.adjustments_count,
      negative: counts.negative,
      lowStock: counts.low_stock,
      outOfStock: counts.out_of_stock,
      inventoryRetailValue: counts.inventory_retail_value,
      inventoryUnits: counts.inventory_units,
      reorderExposureValue: counts.reorder_exposure_value,
      potentialMarginValue: counts.potential_margin_value,
      totalSales: counts.sales,
      voidedSales: counts.voided_sales,
    });
    expect(body.averageUnitRetail).toBeCloseTo(
      round2(counts.inventory_retail_value / counts.inventory_units),
      2,
    );
    expect(body.voidRatePct).toBe(
      round2((counts.voided_sales / counts.sales) * 100),
    );

    const monthKey = await scalar<string>(
      "SELECT to_char(now() AT TIME ZONE 'Asia/Manila', 'YYYY-MM')",
    );
    const current = (
      await query<{ revenue: number; receipts: number; units: number }>(
        `SELECT COALESCE(sum(s.total), 0)::float8 AS revenue,
                count(*)::int AS receipts,
                COALESCE(sum(u.units), 0)::int AS units
           FROM sales s
           LEFT JOIN (
             SELECT receipt_no, sum(qty)::int AS units
               FROM sale_items
              GROUP BY receipt_no
           ) u ON u.receipt_no = s.receipt_no
          WHERE s.status <> 'Voided'
            AND s.doc_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Manila')
                               AT TIME ZONE 'Asia/Manila')
            AND s.doc_date < ((date_trunc('month', now() AT TIME ZONE 'Asia/Manila')
                                + interval '1 month') AT TIME ZONE 'Asia/Manila')`,
      )
    )[0]!;
    expect(body.salesTrend).toHaveLength(24);
    expect(body.salesTrend[body.salesTrend.length - 1].key).toBe(monthKey);
    for (let i = 1; i < body.salesTrend.length; i++) {
      const prev = body.salesTrend[i - 1].key.split("-").map(Number);
      const next = body.salesTrend[i].key.split("-").map(Number);
      const prevIndex = prev[0] * 12 + prev[1];
      const nextIndex = next[0] * 12 + next[1];
      expect(nextIndex).toBe(prevIndex + 1);
    }
    expect(body.monthRevenue).toBe(round2(current.revenue));
    expect(body.monthReceipts).toBe(current.receipts);
    expect(body.monthUnits).toBe(current.units);
    expect(body.previousMonthRevenue).toBe(
      body.salesTrend[body.salesTrend.length - 2].revenue,
    );
    expect(body.averageReceipt).toBeCloseTo(
      body.monthReceipts ? body.monthRevenue / body.monthReceipts : 0,
      6,
    );
    expect(body.revenueChangePct).toBe(
      expectedDelta(body.monthRevenue, body.previousMonthRevenue, 1000),
    );
    expect(body.receiptsChangePct).toBe(
      expectedDelta(
        body.monthReceipts,
        body.previousMonthReceipts,
        3,
      ),
    );
    expect(body.averageReceiptChangePct).toBe(
      expectedDelta(
        body.averageReceipt,
        body.previousMonthReceipts
          ? body.previousMonthRevenue / body.previousMonthReceipts
          : 0,
        100,
      ),
    );
    expect(body.unitsChangePct).toBe(
      expectedDelta(body.monthUnits, body.previousMonthUnits, 5),
    );
    for (const month of body.salesTrend) {
      if (month.costKnown) {
        expect(typeof month.grossProfit).toBe("number");
      } else {
        expect(month.grossProfit).toBeNull();
      }
    }
    expect(body.grossProfitDataAvailable).toBe(true);
    expect(body.ytdYear).toBe(monthKey.slice(0, 4));
    const ytdMonths = body.salesTrend.filter(
      (m: any) => m.key.slice(0, 4) === body.ytdYear,
    );
    expect(body.ytdFromKey).toBe(ytdMonths[0].key);
    expect(body.ytdToKey).toBe(ytdMonths[ytdMonths.length - 1].key);
    expect(body.ytdSales).toBeCloseTo(
      round2(ytdMonths.reduce((sum: number, m: any) => sum + m.revenue, 0)),
      2,
    );
    if (ytdMonths.every((m: any) => m.grossProfit !== null)) {
      expect(body.ytdGrossProfit).toBeCloseTo(
        round2(
          ytdMonths.reduce((sum: number, m: any) => sum + m.grossProfit, 0),
        ),
        2,
      );
      expect(body.ytdMarginPct).toBe(
        round2((body.ytdGrossProfit / body.ytdSales) * 100),
      );
    } else {
      expect(body.ytdGrossProfit).toBeNull();
      expect(body.ytdMarginPct).toBeNull();
    }

    const expectedStockCategories = await query<{ category: string; value: number }>(
      `SELECT COALESCE(NULLIF(category, ''), 'Uncategorized') AS category,
              round(sum(on_hand::numeric * selling_price), 2)::float8 AS value
         FROM products
        WHERE active
        GROUP BY 1
        ORDER BY value DESC, category ASC`,
    );
    expect(
      body.stockValueByCategory.map((r: any) => ({
        category: r.category,
        value: r.value,
      })),
    ).toEqual(expectedStockCategories);
    for (const row of body.stockValueByCategory) {
      expect(row.share).toBeCloseTo(
        counts.inventory_retail_value
          ? round2((row.value / counts.inventory_retail_value) * 100)
          : 0,
        2,
      );
    }

    const expectedNet = await scalar<number>(
      `WITH per AS (
         SELECT s.subtotal, s.discount, sum(i.line_total) AS line_total
           FROM sales s
           JOIN sale_items i ON i.receipt_no = s.receipt_no
          WHERE s.status <> 'Voided'
          GROUP BY s.receipt_no, s.subtotal, s.discount
       )
       SELECT round(sum(
         CASE WHEN subtotal > 0 THEN subtotal ELSE line_total END
         - LEAST(discount, CASE WHEN subtotal > 0 THEN subtotal ELSE line_total END)
       ), 2)::float8
       FROM per`,
    );
    const categoryTotal = body.categorySales.reduce(
      (sum: number, row: any) => sum + row.revenue,
      0,
    );
    expect(categoryTotal).toBeCloseTo(expectedNet, 1);
    for (let i = 1; i < body.categorySales.length; i++) {
      expect(body.categorySales[i - 1].revenue).toBeGreaterThanOrEqual(
        body.categorySales[i].revenue,
      );
    }

    const maxQty = await scalar<number>(
      `SELECT COALESCE(max(total_qty), 0)::int
         FROM (
           SELECT sum(i.qty)::int AS total_qty
             FROM sale_items i
             JOIN sales s ON s.receipt_no = i.receipt_no
            WHERE s.status <> 'Voided'
            GROUP BY i.sku
         ) t`,
    );
    expect(body.topProducts.length).toBeLessThanOrEqual(5);
    expect(body.topProducts.length).toBeGreaterThan(0);
    expect(body.topProducts[0].quantity).toBe(maxQty);
    for (let i = 1; i < body.topProducts.length; i++) {
      expect(body.topProducts[i - 1].quantity).toBeGreaterThanOrEqual(
        body.topProducts[i].quantity,
      );
    }
    for (const row of body.topProducts) {
      expect(["inactive", "out", "low", "ok"]).toContain(row.stockState);
    }

    const ar = (
      await query<{
        unpaid_total: number;
        unpaid_count: number;
        overdue_total: number;
        overdue_count: number;
        paid30_total: number;
        paid30_count: number;
      }>(
        `WITH invoice_sales AS (
           SELECT s.*,
                  lower(payment_status) = 'overdue'
                    OR (
                      lower(payment_status) IN ('unpaid', 'partial')
                      AND balance_due > 0
                      AND due_date IS NOT NULL
                      AND (due_date AT TIME ZONE 'Asia/Manila')::date
                          < (now() AT TIME ZONE 'Asia/Manila')::date
                    ) AS is_overdue,
                  lower(payment_status) IN ('unpaid', 'partial', 'overdue')
                    OR balance_due > 0.004 AS is_open
             FROM sales s
            WHERE status = 'Completed' AND doc_type = 'Invoice'
         )
         SELECT
           round(COALESCE(sum(CASE WHEN is_open AND NOT is_overdue
             THEN CASE WHEN balance_due > 0 THEN balance_due ELSE total END
             ELSE 0 END), 0), 2)::float8 AS unpaid_total,
           count(*) FILTER (WHERE is_open AND NOT is_overdue)::int AS unpaid_count,
           round(COALESCE(sum(CASE WHEN is_open AND is_overdue
             THEN CASE WHEN balance_due > 0 THEN balance_due ELSE total END
             ELSE 0 END), 0), 2)::float8 AS overdue_total,
           count(*) FILTER (WHERE is_open AND is_overdue)::int AS overdue_count,
           round(COALESCE(sum(CASE
             WHEN NOT is_open AND lower(payment_status) = 'paid'
              AND (doc_date AT TIME ZONE 'Asia/Manila')::date
                  >= ((now() AT TIME ZONE 'Asia/Manila')::date - 30)
             THEN total ELSE 0 END), 0), 2)::float8 AS paid30_total,
           count(*) FILTER (
             WHERE NOT is_open AND lower(payment_status) = 'paid'
               AND (doc_date AT TIME ZONE 'Asia/Manila')::date
                   >= ((now() AT TIME ZONE 'Asia/Manila')::date - 30)
           )::int AS paid30_count
         FROM invoice_sales`,
      )
    )[0]!;
    expect(body.arSummary).toEqual({
      unpaidTotal: ar.unpaid_total,
      unpaidCount: ar.unpaid_count,
      overdueTotal: ar.overdue_total,
      overdueCount: ar.overdue_count,
      paid30Total: ar.paid30_total,
      paid30Count: ar.paid30_count,
      openTotal: round2(ar.unpaid_total + ar.overdue_total),
      openCount: ar.unpaid_count + ar.overdue_count,
    });

    const expectedMix = await query<{
      method: string;
      count: number;
      total: number;
    }>(
      `SELECT COALESCE(payment_method, 'Other') AS method,
              count(*)::int AS count,
              round(sum(total), 2)::float8 AS total
         FROM sales
        WHERE status = 'Completed' AND doc_type = 'Sales Receipt'
        GROUP BY 1
        ORDER BY total DESC, method ASC`,
    );
    expect(
      body.paymentMix.map((row: any) => ({
        method: row.method,
        count: row.count,
        total: row.total,
      })),
    ).toEqual(expectedMix);
    const receiptCount = expectedMix.reduce(
      (sum: number, row: any) => sum + row.count,
      0,
    );
    expect(receiptCount).toBeLessThan(counts.completed_sales);
    const mixMonthCounts = Object.values(body.paymentMixByMonth).reduce(
      (sum: number, methods: any) =>
        sum +
        Object.values(methods).reduce(
          (inner: number, entry: any) => inner + entry.count,
          0,
        ),
      0,
    );
    expect(mixMonthCounts).toBe(receiptCount);

    const expectedAlerts = await query<{
      sku: string;
      name: string;
      brand: string;
      models: string;
      category: string;
      quantity: number;
      reorder_level: number;
      state: string;
    }>(
      `SELECT sku, name, brand, models, category,
              on_hand::int AS quantity,
              reorder_level::int AS reorder_level,
              CASE WHEN on_hand <= 0 THEN 'out' ELSE 'low' END AS state
         FROM products
        WHERE active AND on_hand <= reorder_level
        ORDER BY (CASE WHEN on_hand <= 0 THEN 0 ELSE 1 END) ASC,
                 on_hand ASC, lower(name) ASC, sku ASC
        LIMIT 50`,
    );
    expect(body.alerts).toEqual(
      expectedAlerts.map((row) => ({
        sku: row.sku,
        name: row.name,
        brand: row.brand,
        models: row.models,
        category: row.category,
        quantity: row.quantity,
        reorderLevel: row.reorder_level,
        state: row.state,
      })),
    );

    const expectedRecent = await query<{ receipt_no: string }>(
      `SELECT receipt_no
         FROM sales
        ORDER BY doc_date DESC, substring(receipt_no from 5)::bigint DESC
        LIMIT 6`,
    );
    expect(body.recentReceipts.map((r: any) => r.receiptNo)).toEqual(
      expectedRecent.map((r) => r.receipt_no),
    );
    expect(body.recentReceipts).toHaveLength(6);
    for (let i = 1; i < body.recentReceipts.length; i++) {
      expect(
        body.recentReceipts[i - 1].docDateKey >=
          body.recentReceipts[i].docDateKey,
      ).toBe(true);
    }
  });
});
