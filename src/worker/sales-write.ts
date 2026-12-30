import type { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./auth.ts";
import {
  requireAdmin,
  requireUser,
} from "./auth.ts";
import { getDb, query } from "./db.ts";
import {
  salesCreateSchema,
  salesEditSchema,
  salesVoidSchema,
} from "../shared/writes.ts";

const receiptNoParamSchema = z.object({
  receiptNo: z.string().regex(/^AGC-\d{1,12}$/, "Choose a valid receipt."),
});

function toLineJson(lines: unknown[]): string {
  return JSON.stringify(
    lines.map((line) => {
      const l = line as {
        sku: string;
        qty: number;
        unit_price?: number;
        description?: string;
        tax_code?: string;
      };
      return {
        sku: l.sku,
        qty: l.qty,
        ...(l.unit_price !== undefined && { unit_price: l.unit_price }),
        ...(l.description !== undefined && { description: l.description }),
        tax_code: l.tax_code ?? "VAT",
      };
    }),
  );
}

export function registerSalesWriteRoutes(app: Hono<AppEnv>): void {
  // POST /api/sales
  app.post("/api/sales", requireUser, async (c) => {
    const username = c.get("user").username;
    const role = c.get("user").role;
    const sql = getDb(c.env);

    const body = await c.req.json().catch(() => null);
    const parsed = salesCreateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid sales document data." }, 400);
    }
    const data = parsed.data;

    // Encoders may not override unit price.
    if (role !== "admin") {
      for (const line of data.lines) {
        if (line.unit_price !== undefined) {
          return c.json(
            { error: "Unit price is set from the catalog for encoders." },
            400,
          );
        }
      }
    }

    // Sales receipts require a payment method; invoices must not have one.
    if (data.docType === "Sales Receipt" && !data.paymentMethod) {
      return c.json(
        { error: "Sales receipts require a payment method." },
        400,
      );
    }
    if (data.docType === "Invoice" && data.paymentMethod) {
      return c.json(
        { error: "Invoices must not have a payment method." },
        400,
      );
    }

    const docDate = data.docDate ? new Date(data.docDate) : null;
    const dueDate = data.dueDate ? new Date(data.dueDate) : null;

    const rows = await query<{
      out_ok: boolean;
      out_reason: string | null;
      out_receipt_no: string | null;
      out_doc_number: string | null;
      out_doc_date: string | null;
      out_subtotal: number;
      out_discount: number;
      out_tax_amount: number;
      out_total: number;
      out_balance_due: number;
      out_payment_status: string;
      out_payment_method: string | null;
    }>(
      sql,
      `SELECT * FROM sales_create(
        $1::text, $2::uuid, $3::text, $4::text, $5::text, $6::timestamptz,
        $7::text, $8::timestamptz, $9::text, $10::text, $11::numeric(12,2),
        $12::text, $13::jsonb
      )`,
      [
        username,
        data.clientRequestId,
        data.customerId,
        data.docType,
        data.docNumber ?? null,
        docDate,
        data.terms,
        dueDate,
        data.taxMode,
        data.discountType,
        data.discountValue,
        data.paymentMethod ?? null,
        toLineJson(data.lines),
      ],
    );

    const row = rows[0];
    if (!row || !row.out_ok) {
      return c.json(
        { error: row?.out_reason ?? "Could not create sales document." },
        400,
      );
    }

    return c.json({
      receiptNo: row.out_receipt_no,
      docNumber: row.out_doc_number,
      docDate: row.out_doc_date,
      subtotal: Number(row.out_subtotal),
      discount: Number(row.out_discount),
      taxAmount: Number(row.out_tax_amount),
      total: Number(row.out_total),
      balanceDue: Number(row.out_balance_due),
      paymentStatus: row.out_payment_status,
      paymentMethod: row.out_payment_method ?? "",
    });
  });

  // PUT /api/sales/:receiptNo
  app.put("/api/sales/:receiptNo", requireUser, requireAdmin, async (c) => {
    const username = c.get("user").username;
    const sql = getDb(c.env);

    const paramParsed = receiptNoParamSchema.safeParse(c.req.param());
    if (!paramParsed.success) {
      return c.json({ error: "Choose a valid receipt." }, 400);
    }
    const receiptNo = paramParsed.data.receiptNo;

    const body = await c.req.json().catch(() => null);
    const parsed = salesEditSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid edit data." }, 400);
    }
    const data = parsed.data;

    const docDate = data.docDate ? new Date(data.docDate) : null;
    const dueDate = data.dueDate ? new Date(data.dueDate) : null;

    const rows = await query<{
      out_ok: boolean;
      out_reason: string | null;
      out_receipt_no: string | null;
      out_doc_number: string | null;
      out_subtotal: number;
      out_discount: number;
      out_tax_amount: number;
      out_total: number;
      out_balance_due: number;
      out_payment_status: string;
      out_payment_method: string | null;
    }>(
      sql,
      `SELECT * FROM sales_edit(
        $1::text, $2::uuid, $3::text, $4::text, $5::text, $6::timestamptz,
        $7::text, $8::timestamptz, $9::text, $10::text, $11::numeric(12,2),
        $12::text, $13::jsonb
      )`,
      [
        username,
        data.clientRequestId,
        receiptNo,
        data.reason,
        data.docNumber ?? null,
        docDate,
        data.terms ?? null,
        dueDate,
        data.taxMode ?? null,
        data.discountType ?? null,
        data.discountValue ?? null,
        data.paymentMethod ?? null,
        data.lines !== undefined ? toLineJson(data.lines) : null,
      ],
    );

    const row = rows[0];
    if (!row || !row.out_ok) {
      return c.json(
        { error: row?.out_reason ?? "Could not edit sales document." },
        400,
      );
    }

    return c.json({
      receiptNo: row.out_receipt_no,
      docNumber: row.out_doc_number,
      subtotal: Number(row.out_subtotal),
      discount: Number(row.out_discount),
      taxAmount: Number(row.out_tax_amount),
      total: Number(row.out_total),
      balanceDue: Number(row.out_balance_due),
      paymentStatus: row.out_payment_status,
      paymentMethod: row.out_payment_method ?? "",
    });
  });

  // POST /api/sales/:receiptNo/void
  app.post("/api/sales/:receiptNo/void", requireUser, requireAdmin, async (c) => {
    const username = c.get("user").username;
    const sql = getDb(c.env);

    const paramParsed = receiptNoParamSchema.safeParse(c.req.param());
    if (!paramParsed.success) {
      return c.json({ error: "Choose a valid receipt." }, 400);
    }
    const receiptNo = paramParsed.data.receiptNo;

    const body = await c.req.json().catch(() => null);
    const parsed = salesVoidSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid void data." }, 400);
    }
    const data = parsed.data;

    const rows = await query<{
      out_ok: boolean;
      out_reason: string | null;
      out_receipt_no: string | null;
    }>(
      sql,
      `SELECT * FROM sales_void($1::text, $2::uuid, $3::text, $4::text)`,
      [username, data.clientRequestId, receiptNo, data.reason],
    );

    const row = rows[0];
    if (!row || !row.out_ok) {
      return c.json(
        { error: row?.out_reason ?? "Could not void sales document." },
        400,
      );
    }

    return c.json({
      receiptNo: row.out_receipt_no,
    });
  });
}
