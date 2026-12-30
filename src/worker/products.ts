import type { Hono } from "hono";
import { productQuerySchema } from "../shared/reads.ts";
import type { AppEnv } from "./auth.ts";
import { requireUser } from "./auth.ts";
import { getDb, query } from "./db.ts";
import { containsPattern } from "./read-utils.ts";

interface ProductRow {
  sku: string;
  name: string;
  category: string;
  brand: string;
  models: string;
  selling_price: number;
  on_hand: number;
  reorder_level: number;
  active: boolean;
  cost_price?: number;
}

interface FacetRow {
  kind: "category" | "brand";
  value: string;
}

const SORT_EXPRESSIONS: Record<string, string> = {
  part: "lower(p.name)",
  fitment: "lower(COALESCE(NULLIF(p.models, ''), 'Universal'))",
  category: "lower(p.category)",
  sellingPrice: "p.selling_price",
  costPrice: "p.cost_price",
  margin:
    "CASE WHEN p.selling_price > 0 THEN ((p.selling_price - p.cost_price) / p.selling_price) * 100 ELSE 0 END",
  quantity: "p.on_hand",
  reorderLevel: "p.reorder_level",
  status:
    "CASE WHEN NOT p.active THEN 'Inactive' WHEN p.on_hand <= 0 THEN 'Out of stock' WHEN p.on_hand <= p.reorder_level THEN 'Low' ELSE 'In stock' END",
};

const TEXT_SORTS = new Set([
  "part",
  "fitment",
  "category",
  "status",
]);

export function registerProductRoutes(app: Hono<AppEnv>): void {
  app.get("/api/products", requireUser, async (c) => {
    const parsed = productQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: "Choose valid product filters." }, 400);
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

    if (!isAdmin || filters.activeOnly) {
      where.push("p.active = true");
    }
    if (filters.category) {
      where.push(`p.category = ${addParam(filters.category)}`);
    }
    if (filters.brand) {
      where.push(`p.brand = ${addParam(filters.brand)}`);
    }
    if (filters.stock === "attention") {
      where.push("p.on_hand <= p.reorder_level");
    } else if (filters.stock === "out") {
      where.push("p.on_hand <= 0");
    } else if (filters.stock === "available") {
      where.push("p.on_hand > p.reorder_level");
    }
    if (filters.query) {
      const pattern = addParam(containsPattern(filters.query));
      where.push(
        `(p.sku ILIKE ${pattern}
          OR p.name ILIKE ${pattern}
          OR p.category ILIKE ${pattern}
          OR p.brand ILIKE ${pattern}
          OR p.models ILIKE ${pattern})`,
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const visibleWhereSql = isAdmin ? "" : "WHERE p.active = true";

    let sortKey = SORT_EXPRESSIONS[filters.sortBy] ? filters.sortBy : "";
    if (!isAdmin && (sortKey === "costPrice" || sortKey === "margin")) {
      sortKey = "";
    }

    let orderBy: string;
    if (sortKey) {
      const expression = SORT_EXPRESSIONS[sortKey]!;
      const direction = filters.sortDir.toUpperCase();
      if (TEXT_SORTS.has(sortKey)) {
        orderBy = `(${expression} IS NULL OR ${expression} = '') ASC, ${expression} ${direction}`;
      } else {
        orderBy = `${expression} ${direction}`;
      }
      orderBy += ", lower(p.category) ASC, lower(p.name) ASC, p.sku ASC";
    } else {
      orderBy = "lower(p.category) ASC, lower(p.name) ASC, p.sku ASC";
    }

    const [countRows, facetRows] = await Promise.all([
      query<{ total: number }>(
        sql,
        `SELECT count(*)::int AS total FROM products p ${whereSql}`,
        whereParams,
      ),
      query<FacetRow>(
        sql,
        `SELECT DISTINCT 'category' AS kind, category AS value
           FROM products p
           ${visibleWhereSql}
         UNION ALL
         SELECT DISTINCT 'brand' AS kind, brand AS value
           FROM products p
           ${visibleWhereSql}
          ORDER BY kind, value`,
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(filters.page, pageCount);
    const offset = (page - 1) * filters.pageSize;

    const rowParams = [...whereParams, filters.pageSize, offset];
    const limitPlaceholder = `$${whereParams.length + 1}`;
    const offsetPlaceholder = `$${whereParams.length + 2}`;

    const rows = await query<ProductRow>(
      sql,
      `SELECT p.sku,
              p.name,
              p.category,
              p.brand,
              p.models,
              p.selling_price::float8 AS selling_price,
              p.on_hand::int AS on_hand,
              p.reorder_level::int AS reorder_level,
              p.active
              ${isAdmin ? ", p.cost_price::float8 AS cost_price" : ""}
         FROM products p
         ${whereSql}
        ORDER BY ${orderBy}
        LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
      rowParams,
    );

    const categories: string[] = [];
    const brands: string[] = [];
    for (const facet of facetRows) {
      if (facet.kind === "category") categories.push(facet.value);
      else brands.push(facet.value);
    }

    return c.json({
      rows: rows.map((row) => {
        const mapped: Record<string, unknown> = {
          sku: row.sku,
          name: row.name,
          category: row.category,
          brand: row.brand,
          models: row.models,
          sellingPrice: Number(row.selling_price),
          quantity: Number(row.on_hand),
          reorderLevel: Number(row.reorder_level),
          active: row.active,
        };
        if (isAdmin) {
          mapped.costPrice = Number(row.cost_price ?? 0);
        }
        return mapped;
      }),
      total,
      page,
      pageSize: filters.pageSize,
      pageCount,
      categories,
      brands,
    });
  });
}
