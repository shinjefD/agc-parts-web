import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertDevBranch, getDb, type Db } from "../db/client.ts";
import { requireEnv } from "../db/env.ts";
import { app } from "../src/worker/app.ts";

const ORIGIN = "http://localhost";

let sql: Db;
let env: { DATABASE_URL: string };
let adminToken: string;
let encoderToken: string;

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
  options: {
    method?: string;
    body?: unknown;
    cookie?: string;
    origin?: string | null;
  } = {},
): Promise<Response> {
  const headers = new Headers({ Origin: options.origin ?? ORIGIN });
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
): Promise<{ status: number; body: T }> {
  const response = await call(path, cookie ? { cookie } : {});
  const body = (await response.json()) as T;
  return { status: response.status, body };
}

async function postJson<T = any>(
  path: string,
  body: unknown,
  cookie: string,
): Promise<{ status: number; body: T }> {
  const response = await call(path, { method: "POST", body, cookie });
  const data = (await response.json()) as T;
  return { status: response.status, body: data };
}

async function putJson<T = any>(
  path: string,
  body: unknown,
  cookie: string,
): Promise<{ status: number; body: T }> {
  const response = await call(path, { method: "PUT", body, cookie });
  const data = (await response.json()) as T;
  return { status: response.status, body: data };
}

function round2(value: number): number {
  return Math.round((value + Math.sign(value) * 1e-9) * 100) / 100;
}

// Find a product with enough stock for testing
async function findProductWithStock(minQty = 5): Promise<{
  sku: string;
  name: string;
  sellingPrice: number;
  costPrice: number;
  onHand: number;
}> {
  const rows = await query<{
    sku: string;
    name: string;
    selling_price: number;
    cost_price: number;
    on_hand: number;
  }>(
    `SELECT sku, name, selling_price::float8 AS selling_price,
            cost_price::float8 AS cost_price,
            on_hand::int AS on_hand
       FROM products
      WHERE active AND on_hand >= $1
      ORDER BY on_hand ASC
      LIMIT 1`,
    [minQty],
  );
  if (!rows[0]) throw new Error(`No product with ${minQty}+ units in stock`);
  const r = rows[0];
  return {
    sku: r.sku,
    name: r.name,
    sellingPrice: r.selling_price,
    costPrice: r.cost_price,
    onHand: r.on_hand,
  };
}

let testProduct: {
  sku: string;
  name: string;
  sellingPrice: number;
  costPrice: number;
  onHand: number;
};
let testCustomerId: string;

beforeAll(async () => {
  sql = getDb();
  await assertDevBranch(sql);
  env = { DATABASE_URL: requireEnv("DATABASE_URL") };

  testProduct = await findProductWithStock(50);

  // Ensure a test customer exists
  testCustomerId = "CUST-9902";
  await query(
    `INSERT INTO customers (id, name, mobile, address, type, created_at)
     VALUES ($1, 'Phase Five Fixture', '0900-000-9902', 'Fixture address', 'reseller', now())
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
    [testCustomerId],
  );

  // Clean idempotency rows from previous runs
  await query("DELETE FROM idempotency");

  adminToken = await login("owner", requireEnv("SEED_ADMIN_PIN"));
  encoderToken = await login("encoder", requireEnv("SEED_ENCODER_PIN"));
});

afterAll(async () => {
  // Clean up test sales referencing our fixture customer
  await query("DELETE FROM sale_items WHERE receipt_no IN (SELECT receipt_no FROM sales WHERE customer_id = $1)", [
    testCustomerId,
  ]);
  await query("DELETE FROM sales WHERE customer_id = $1", [testCustomerId]);
  await query("DELETE FROM customers WHERE id = $1", [testCustomerId]);
  await query("DELETE FROM sessions");
});

describe("Phase 5 POST /api/sales", () => {
  function makePayload(overrides: Record<string, unknown> = {}) {
    return {
      clientRequestId: "11111111-1111-4111-8111-111111111001",
      docType: "Sales Receipt" as const,
      customerId: testCustomerId,
      terms: "Due on receipt" as const,
      taxMode: "Non-VAT" as const,
      discountType: "amount" as const,
      discountValue: 0,
      paymentMethod: "Cash" as const,
      lines: [
        {
          sku: testProduct.sku,
          qty: 2,
          tax_code: "VAT" as const,
        },
      ],
      ...overrides,
    };
  }

  it("creates a sales receipt for an encoder", async () => {
    const response = await postJson("/api/sales", makePayload(), encoderToken);
    expect(response.status).toBe(200);
    expect(response.body.receiptNo).toMatch(/^AGC-\d+$/);
    expect(response.body.docNumber).toBe(response.body.receiptNo);
    expect(response.body.subtotal).toBe(round2(testProduct.sellingPrice * 2));
    expect(response.body.discount).toBe(0);
    expect(response.body.taxAmount).toBe(0);
    expect(response.body.total).toBe(response.body.subtotal);
    expect(response.body.balanceDue).toBe(0);
    expect(response.body.paymentStatus).toBe("Paid");
    expect(response.body.paymentMethod).toBe("Cash");

    // Verify stock was decremented
    const onHand = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    expect(onHand).toBe(testProduct.onHand - 2);
  });

  it("rejects missing clientRequestId", async () => {
    const { status } = await postJson(
      "/api/sales",
      { ...makePayload(), clientRequestId: "not-a-uuid" },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects empty lines array", async () => {
    const { status } = await postJson(
      "/api/sales",
      { ...makePayload(), lines: [] },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects qty over 10000 per part", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111002",
        lines: [{ sku: testProduct.sku, qty: 10001 }],
      },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects duplicate SKU with different price", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111003",
        lines: [
          { sku: testProduct.sku, qty: 1, unit_price: 100 },
          { sku: testProduct.sku, qty: 1, unit_price: 200 },
        ],
      },
      adminToken,
    );
    expect(status).toBe(400);
  });

  it("rejects insufficient stock", async () => {
    const onHand = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111004",
        lines: [{ sku: testProduct.sku, qty: onHand + 1 }],
      },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("supports idempotency: repeated request ID returns same result, writes nothing", async () => {
    const idemId = "11111111-1111-4111-8111-111111111001";
    const payload = {
      ...makePayload(),
      clientRequestId: idemId,
      lines: [{ sku: testProduct.sku, qty: 2 }],
    };

    const response1 = await postJson("/api/sales", payload, encoderToken);
    expect(response1.status).toBe(200);
    const receiptNo1 = response1.body.receiptNo;

    const onHandBeforeRetry = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );

    const response2 = await postJson("/api/sales", payload, encoderToken);
    expect(response2.status).toBe(200);
    expect(response2.body.receiptNo).toBe(receiptNo1);
    expect(response2.body.total).toBe(response1.body.total);

    const onHandAfterRetry = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    expect(onHandAfterRetry).toBe(onHandBeforeRetry);
  });

  it("creates a sales receipt with VAT lines", async () => {
    const payload = {
      ...makePayload(),
      clientRequestId: "11111111-1111-4111-8111-111111111010",
      docType: "Sales Receipt" as const,
      taxMode: "VAT" as const,
      lines: [{ sku: testProduct.sku, qty: 2, tax_code: "VAT" }],
    };
    const response = await postJson("/api/sales", payload, adminToken);
    expect(response.status).toBe(200);
    const lineTotal = round2(testProduct.sellingPrice * 2);
    const vatTax = round2(lineTotal * 0.12);
    expect(response.body.taxAmount).toBe(vatTax);
    expect(response.body.total).toBe(round2(lineTotal + vatTax));
    expect(response.body.paymentStatus).toBe("Paid");
    expect(response.body.paymentMethod).toBe("Cash");
  });

  it("creates an invoice with no payment method", async () => {
    const payload = {
      ...makePayload(),
      clientRequestId: "11111111-1111-4111-8111-111111111011",
      docType: "Invoice" as const,
      terms: "Net 30" as const,
      paymentMethod: undefined,
      lines: [{ sku: testProduct.sku, qty: 1 }],
    };
    const response = await postJson("/api/sales", payload, adminToken);
    expect(response.status).toBe(200);
    expect(response.body.paymentMethod).toBe("");
    expect(response.body.paymentStatus).toBe("Unpaid");
    expect(response.body.balanceDue).toBe(response.body.total);

    // Due date should be doc_date + 30 days
    const { body: detail } = await getJson(
      `/api/sales/${response.body.receiptNo}`,
      adminToken,
    );
    expect(detail.docType).toBe("Invoice");
    expect(detail.paymentMethod).toBe("");
  });

  it("blocks encoder from overriding unit price", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111012",
        lines: [{ sku: testProduct.sku, qty: 1, unit_price: 999 }],
      },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("allows admin to override unit price", async () => {
    const response = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111013",
        lines: [{ sku: testProduct.sku, qty: 1, unit_price: 500 }],
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(500);
  });

  it("rejects encoder discount >= subtotal", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111014",
        discountType: "amount",
        discountValue: testProduct.sellingPrice * 2,
        lines: [{ sku: testProduct.sku, qty: 2 }],
      },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("allows admin discount up to subtotal", async () => {
    const response = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111015",
        discountType: "amount",
        discountValue: testProduct.sellingPrice * 2,
        lines: [{ sku: testProduct.sku, qty: 2 }],
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.discount).toBe(testProduct.sellingPrice * 2);
    expect(response.body.total).toBe(0);
    expect(response.body.paymentStatus).toBe("Paid");
  });

  it("rejects missing payment method for sales receipt", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111016",
        paymentMethod: undefined,
      },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects payment method on invoice", async () => {
    const { status } = await postJson(
      "/api/sales",
      {
        ...makePayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111017",
        docType: "Invoice",
        paymentMethod: "Cash",
      },
      adminToken,
    );
    expect(status).toBe(400);
  });
});

describe("Phase 5 PUT /api/sales/:receiptNo", () => {
  let editReceiptNo: string;

  beforeAll(async () => {
    // Create a receipt to edit
    const response = await postJson(
      "/api/sales",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111101",
        docType: "Sales Receipt",
        customerId: testCustomerId,
        paymentMethod: "Cash",
        lines: [{ sku: testProduct.sku, qty: 1 }],
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    editReceiptNo = response.body.receiptNo;
  });

  afterAll(async () => {
    await query("DELETE FROM sale_items WHERE receipt_no = $1", [
      editReceiptNo,
    ]);
    await query("DELETE FROM sales WHERE receipt_no = $1", [editReceiptNo]);
  });

  it("edits line quantities and returns stock correctly", async () => {
    const onHandBefore = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );

    const response = await putJson(
      `/api/sales/${editReceiptNo}`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111102",
        reason: "Correct quantity error",
        lines: [{ sku: testProduct.sku, qty: 3 }],
      },
      adminToken,
    );
    expect(response.status).toBe(200);

    // Stock should be: onHandBefore - 1 (original) + 1 (returned) - 3 (new) = onHandBefore - 3
    const onHandAfter = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    // Return 1 old unit, deduct 3 new units = net -2
    expect(onHandAfter).toBe(onHandBefore - 2);
    expect(response.body.total).toBe(round2(testProduct.sellingPrice * 3));
  });

  it("blocks non-admin from editing", async () => {
    const { status } = await putJson(
      `/api/sales/${editReceiptNo}`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111103",
        reason: "Encoder edit attempt",
      },
      encoderToken,
    );
    expect(status).toBe(403);
  });

  it("supports idempotency on edit", async () => {
    const response1 = await putJson(
      `/api/sales/${editReceiptNo}`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111104",
        reason: "Idempotency test",
        lines: [{ sku: testProduct.sku, qty: 3 }],
      },
      adminToken,
    );
    expect(response1.status).toBe(200);

    const response2 = await putJson(
      `/api/sales/${editReceiptNo}`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111104",
        reason: "Different reason",
        lines: [{ sku: testProduct.sku, qty: 5 }],
      },
      adminToken,
    );
    expect(response2.status).toBe(200);
    expect(response2.body.total).toBe(response1.body.total);
  });
});

describe("Phase 5 POST /api/sales/:receiptNo/void", () => {
  let voidReceiptNo: string;

  beforeAll(async () => {
    const response = await postJson(
      "/api/sales",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111201",
        docType: "Sales Receipt",
        customerId: testCustomerId,
        paymentMethod: "Cash",
        lines: [{ sku: testProduct.sku, qty: 2 }],
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    voidReceiptNo = response.body.receiptNo;
  });

  afterAll(async () => {
    await query("DELETE FROM sale_items WHERE receipt_no = $1", [
      voidReceiptNo,
    ]);
    await query("DELETE FROM sales WHERE receipt_no = $1", [voidReceiptNo]);
  });

  it("voids a receipt and restores stock", async () => {
    const onHandBefore = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );

    const response = await postJson(
      `/api/sales/${voidReceiptNo}/void`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111202",
        reason: "Customer cancelled",
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.receiptNo).toBe(voidReceiptNo);

    const onHandAfter = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    expect(onHandAfter).toBe(onHandBefore + 2);

    const { body: detail } = await getJson(
      `/api/sales/${voidReceiptNo}`,
      adminToken,
    );
    expect(detail.status).toBe("Voided");
    expect(detail.paymentStatus).toBe("Voided");
    expect(detail.voidedBy).toBe("owner");
    expect(detail.voidReason).toBe("Customer cancelled");
  });

  it("blocks encoder from voiding", async () => {
    // Create another receipt for encoder to try voiding
    const createResp = await postJson(
      "/api/sales",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111203",
        docType: "Sales Receipt",
        customerId: testCustomerId,
        paymentMethod: "Cash",
        lines: [{ sku: testProduct.sku, qty: 1 }],
      },
      adminToken,
    );
    expect(createResp.status).toBe(200);
    const encoderReceipt = createResp.body.receiptNo;

    const voidResp = await postJson(
      `/api/sales/${encoderReceipt}/void`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111204",
        reason: "Encoder void attempt",
      },
      encoderToken,
    );
    expect(voidResp.status).toBe(403);

    // Clean up
    await query("DELETE FROM sale_items WHERE receipt_no = $1", [
      encoderReceipt,
    ]);
    await query("DELETE FROM sales WHERE receipt_no = $1", [encoderReceipt]);
  });

  it("rejects voiding an already voided receipt", async () => {
    const { status } = await postJson(
      `/api/sales/${voidReceiptNo}/void`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111205",
        reason: "Double void",
      },
      adminToken,
    );
    expect(status).toBe(400);
  });

  it("rejects void reason too short", async () => {
    // Create a fresh receipt
    const createResp = await postJson(
      "/api/sales",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111206",
        docType: "Sales Receipt",
        customerId: testCustomerId,
        paymentMethod: "Cash",
        lines: [{ sku: testProduct.sku, qty: 1 }],
      },
      adminToken,
    );
    expect(createResp.status).toBe(200);
    const freshReceipt = createResp.body.receiptNo;

    const { status } = await postJson(
      `/api/sales/${freshReceipt}/void`,
      {
        clientRequestId: "11111111-1111-4111-8111-111111111207",
        reason: "No",
      },
      adminToken,
    );
    expect(status).toBe(400);

    await query("DELETE FROM sale_items WHERE receipt_no = $1", [freshReceipt]);
    await query("DELETE FROM sales WHERE receipt_no = $1", [freshReceipt]);
  });
});

describe("Phase 5 POST /api/stock/receive", () => {
  it("receives stock and increases on_hand", async () => {
    const onHandBefore = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );

    const response = await postJson(
      "/api/stock/receive",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111301",
        sku: testProduct.sku,
        qty: 10,
        unitCost: 100,
        supplier: "Test Supplier",
      },
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.id).toMatch(/^IN-\d+$/);
    expect(response.body.qty).toBe(10);
    expect(response.body.unitCost).toBe(100);
    expect(response.body.supplier).toBe("Test Supplier");

    const onHandAfter = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    expect(onHandAfter).toBe(onHandBefore + 10);
  });

  it("blocks encoder from receiving stock", async () => {
    const { status } = await postJson(
      "/api/stock/receive",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111302",
        sku: testProduct.sku,
        qty: 5,
        unitCost: 100,
        supplier: "Test Supplier",
      },
      encoderToken,
    );
    expect(status).toBe(403);
  });

  it("supports idempotency on stock receive", async () => {
    const response1 = await postJson(
      "/api/stock/receive",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111303",
        sku: testProduct.sku,
        qty: 5,
        unitCost: 100,
        supplier: "Test Supplier",
      },
      adminToken,
    );
    expect(response1.status).toBe(200);

    const response2 = await postJson(
      "/api/stock/receive",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111303",
        sku: testProduct.sku,
        qty: 999,
        unitCost: 999,
        supplier: "Different",
      },
      adminToken,
    );
    expect(response2.status).toBe(200);
    expect(response2.body.qty).toBe(response1.body.qty);
    expect(response2.body.unitCost).toBe(response1.body.unitCost);
  });
});

describe("Phase 5 POST /api/stock/adjust", () => {
  it("adjusts stock upward and downward", async () => {
    const onHandBefore = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );

    const upResp = await postJson(
      "/api/stock/adjust",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111401",
        sku: testProduct.sku,
        qtyChange: 5,
        reason: "Found extra stock",
      },
      adminToken,
    );
    expect(upResp.status).toBe(200);

    const downResp = await postJson(
      "/api/stock/adjust",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111402",
        sku: testProduct.sku,
        qtyChange: -3,
        reason: "Damaged goods",
      },
      adminToken,
    );
    expect(downResp.status).toBe(200);

    const onHandAfter = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    expect(onHandAfter).toBe(onHandBefore + 5 - 3);
  });

  it("rejects stock adjustment that would go negative", async () => {
    const onHand = await scalar<number>(
      "SELECT on_hand::int FROM products WHERE sku = $1",
      [testProduct.sku],
    );
    const { status } = await postJson(
      "/api/stock/adjust",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111403",
        sku: testProduct.sku,
        qtyChange: -(onHand + 1),
        reason: "Too much",
      },
      adminToken,
    );
    expect(status).toBe(400);
  });

  it("rejects zero quantity change", async () => {
    const { status } = await postJson(
      "/api/stock/adjust",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111404",
        sku: testProduct.sku,
        qtyChange: 0,
        reason: "No change",
      },
      adminToken,
    );
    expect(status).toBe(400);
  });

  it("blocks encoder from adjusting stock", async () => {
    const { status } = await postJson(
      "/api/stock/adjust",
      {
        clientRequestId: "11111111-1111-4111-8111-111111111405",
        sku: testProduct.sku,
        qtyChange: 1,
        reason: "Encoder adjust",
      },
      encoderToken,
    );
    expect(status).toBe(403);
  });
});

describe("Phase 5 POST /api/customers", () => {
  function makeCustomerPayload(overrides: Record<string, unknown> = {}) {
    return {
      clientRequestId: "11111111-1111-4111-8111-111111111501",
      name: "Test Customer",
      type: "walk-in",
      mobile: "0912-345-6789",
      address: "123 Test Street",
      ...overrides,
    };
  }

  it("creates a customer as encoder", async () => {
    const response = await postJson("/api/customers", makeCustomerPayload(), encoderToken);
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.customer.customerId).toMatch(/^CUST-\d{4}$/);
    expect(response.body.customer.name).toBe("Test Customer");
    expect(response.body.customer.mobile).toBe("0912-345-6789");
    expect(response.body.customer.address).toBe("123 Test Street");
    expect(response.body.customer.type).toBe("walk-in");

    // Verify in DB
    const rows = await query<{ id: string }>(
      "SELECT id FROM customers WHERE id = $1",
      [response.body.customer.customerId],
    );
    expect(rows.length).toBe(1);
  });

  it("creates a customer as admin", async () => {
    const response = await postJson(
      "/api/customers",
      { ...makeCustomerPayload(), clientRequestId: "11111111-1111-4111-8111-111111111502", name: "Admin Customer" },
      adminToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it("stores mobile as N/A when blank", async () => {
    const response = await postJson(
      "/api/customers",
      {
        ...makeCustomerPayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111503",
        name: "Mobile NA Customer",
        mobile: "",
      },
      encoderToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.customer.mobile).toBe("N/A");
  });

  it("stores address as Not provided when blank", async () => {
    const response = await postJson(
      "/api/customers",
      {
        ...makeCustomerPayload(),
        clientRequestId: "11111111-1111-4111-8111-111111111504",
        name: "Address NA Customer",
        address: "",
      },
      encoderToken,
    );
    expect(response.status).toBe(200);
    expect(response.body.customer.address).toBe("Not provided");
  });

  it("rejects name under 2 chars", async () => {
    const { status } = await postJson(
      "/api/customers",
      { ...makeCustomerPayload(), clientRequestId: "11111111-1111-4111-8111-111111111505", name: "X" },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects invalid customer type", async () => {
    const { status } = await postJson(
      "/api/customers",
      { ...makeCustomerPayload(), clientRequestId: "11111111-1111-4111-8111-111111111506", type: "vip" as string },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("rejects invalid mobile format", async () => {
    const { status } = await postJson(
      "/api/customers",
      { ...makeCustomerPayload(), clientRequestId: "11111111-1111-4111-8111-111111111507", mobile: "abc" },
      encoderToken,
    );
    expect(status).toBe(400);
  });

  it("supports idempotency: repeated request ID returns same result", async () => {
    const idemId = "11111111-1111-4111-8111-111111111508";
    const payload = { ...makeCustomerPayload(), clientRequestId: idemId, name: "Idem Customer" };

    const response1 = await postJson("/api/customers", payload, encoderToken);
    expect(response1.status).toBe(200);
    const id1 = response1.body.customer.customerId;

    const response2 = await postJson("/api/customers", { ...payload, name: "Different Name" }, encoderToken);
    expect(response2.status).toBe(200);
    expect(response2.body.customer.customerId).toBe(id1);
    expect(response2.body.customer.name).toBe("Idem Customer");
  });
});
