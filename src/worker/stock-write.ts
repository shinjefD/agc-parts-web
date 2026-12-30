import type { Hono } from "hono";
import type { AppEnv } from "./auth.ts";
import { requireAdmin, requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import {
  stockReceiveSchema,
  stockAdjustSchema,
} from "../shared/writes.ts";

export function registerStockWriteRoutes(app: Hono<AppEnv>): void {
  // POST /api/stock/receive
  app.post("/api/stock/receive", requireUser, requireAdmin, async (c) => {
    const username = c.get("user").username;
    const sql = getDb(c.env);

    const body = await c.req.json().catch(() => null);
    const parsed = stockReceiveSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid stock receive data." }, 400);
    }
    const data = parsed.data;

    const rows = await query<{
      out_ok: boolean;
      out_reason: string | null;
      out_id: string | null;
      out_qty: number;
      out_unit_cost: number;
      out_supplier: string;
    }>(
      sql,
      `SELECT * FROM stock_receive(
        $1::text, $2::uuid, $3::text, $4::int, $5::numeric(12,2), $6::text
      )`,
      [
        username,
        data.clientRequestId,
        data.sku,
        data.qty,
        data.unitCost,
        data.supplier,
      ],
    );

    const row = rows[0];
    if (!row || !row.out_ok) {
      return c.json(
        { error: row?.out_reason ?? "Could not receive stock." },
        400,
      );
    }

    return c.json({
      id: row.out_id,
      sku: data.sku,
      qty: row.out_qty,
      unitCost: Number(row.out_unit_cost),
      supplier: row.out_supplier,
    });
  });

  // POST /api/stock/adjust
  app.post("/api/stock/adjust", requireUser, requireAdmin, async (c) => {
    const username = c.get("user").username;
    const sql = getDb(c.env);

    const body = await c.req.json().catch(() => null);
    const parsed = stockAdjustSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid stock adjustment data." }, 400);
    }
    const data = parsed.data;

    const rows = await query<{
      out_ok: boolean;
      out_reason: string | null;
      out_id: string | null;
      out_qty_change: number;
      out_reason_out: string;
    }>(
      sql,
      `SELECT * FROM stock_adjust(
        $1::text, $2::uuid, $3::text, $4::int, $5::text
      )`,
      [
        username,
        data.clientRequestId,
        data.sku,
        data.qtyChange,
        data.reason,
      ],
    );

    const row = rows[0];
    if (!row || !row.out_ok) {
      return c.json(
        { error: row?.out_reason ?? "Could not adjust stock." },
        400,
      );
    }

    return c.json({
      id: row.out_id,
      sku: data.sku,
      qtyChange: row.out_qty_change,
      reason: row.out_reason_out,
    });
  });
}
