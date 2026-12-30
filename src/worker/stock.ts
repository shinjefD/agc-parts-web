import type { Hono } from "hono";
import type { AppEnv } from "./auth.ts";
import { requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import { dateKeySql, dateLabelSql } from "./read-utils.ts";

interface MovementRow {
  id: string;
  date: string;
  date_key: string;
  sku: string;
  name: string;
  type: string;
  quantity: number;
  detail: string;
  user_name: string;
}

export function registerStockReadRoutes(app: Hono<AppEnv>): void {
  app.get("/api/stock/movements", requireUser, async (c) => {
    const sql = getDb(c.env);
    const isAdmin = c.get("user").role === "admin";
    const rows = await query<MovementRow>(
      sql,
      `SELECT m.id,
              m.date,
              m.date_key,
              m.sku,
              m.name,
              m.type,
              m.quantity,
              m.detail,
              m.user_name
         FROM (
           (
             SELECT si.id,
                    si.created_at,
                    0 AS source_rank,
                    ${dateLabelSql("si.created_at")} AS date,
                    ${dateKeySql("si.created_at")} AS date_key,
                    si.sku,
                    CASE
                      WHEN $1::boolean OR p.active THEN p.name
                      ELSE 'Unknown part'
                    END AS name,
                    'Delivery'::text AS type,
                    si.qty::int AS quantity,
                    si.supplier AS detail,
                    si.username AS user_name
               FROM stock_in si
               JOIN products p ON p.sku = si.sku
              ORDER BY si.created_at DESC, si.id ASC
              LIMIT 80
           )
           UNION ALL
           (
             SELECT sa.id,
                    sa.created_at,
                    1 AS source_rank,
                    ${dateLabelSql("sa.created_at")} AS date,
                    ${dateKeySql("sa.created_at")} AS date_key,
                    sa.sku,
                    CASE
                      WHEN $1::boolean OR p.active THEN p.name
                      ELSE 'Unknown part'
                    END AS name,
                    'Adjustment'::text AS type,
                    sa.qty_change::int AS quantity,
                    sa.reason AS detail,
                    sa.username AS user_name
               FROM stock_adjustments sa
               JOIN products p ON p.sku = sa.sku
              ORDER BY sa.created_at DESC, sa.id ASC
              LIMIT 80
           )
         ) m
        ORDER BY m.created_at DESC, m.source_rank ASC, m.id ASC
        LIMIT 80`,
      [isAdmin],
    );

    return c.json({
      movements: rows.map((row) => ({
        id: row.id,
        date: row.date,
        dateKey: row.date_key,
        sku: row.sku,
        name: row.name,
        type: row.type,
        quantity: Number(row.quantity),
        detail: row.detail,
        userName: row.user_name,
      })),
    });
  });
}
