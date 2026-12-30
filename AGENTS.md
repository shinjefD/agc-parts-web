# AGC Parts: migrate from Apps Script + Sheets to React + Cloudflare + Neon

## 0. Mission and rules

Rebuild https://github.com/shinjefD/agc-parts-dashboard (reference commit `113a2b4`) as a fast web app at $0/month.

- Work only in the private repo `agc-parts-web`. Never modify the old repo.
- The old code in `../agc-parts-dashboard/src` defines behaviour. **The decisions in this file override it.** For anything else unclear or conflicting, stop and ask.
- The old Sheet holds demo data only. No data import or cutover is needed.
- Never commit secrets, connection strings, PINs or real customer data.
- Do one phase at a time. Run its checks, commit, report, and wait for approval.
- Ask before creating cloud resources, deploying, running SQL on the production branch, or adding a paid service.
- Check current official docs before using Wrangler, Neon or driver APIs.

## 1. Why the old app is slow

Uncached requests read whole sheets and join, filter and total them in JavaScript. Writes share one lock and clear the cache.

Filter, sort, paginate and total in indexed SQL. **Never load a whole table into the Worker.**

## 2. Stack

| Layer | Choice |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router, TanStack Query |
| Hosting and API | One Cloudflare Worker with Static Assets; Hono routes under `/api/*` |
| Database | Neon Postgres, Singapore region |
| Driver | `@neondatabase/serverless`, HTTP mode |
| Validation | Zod, shared by client and server |
| Migrations | Numbered SQL files in `db/migrations/` |
| Tests | Vitest against the Neon `dev` branch |

Free-plan limits (checked December 2026, re-verify): 100,000 Worker requests/day, **10 ms CPU per request**, 1 GB database, 100 Neon CU-hours/month, 5 GB transfer/month. No heavy work in the Worker and no keep-alive pings.

```
src/web/  src/worker/  src/shared/  db/migrations/  db/seed/  tests/
wrangler.jsonc  (SPA fallback, run_worker_first ["/api/*"], smart placement)
```

Unknown `/api/*` routes return a JSON 404.

## 3. Database

Money is `numeric(12,2)`, PHP. Times are `timestamptz`, shown and grouped in `Asia/Manila`.

| Table | Columns |
| --- | --- |
| users | username PK, display_name, role (admin/encoder), pin_hash, active, failed_attempts, locked_until |
| sessions | token_hash PK, username, expires_at |
| products | sku PK, name, category, brand, models, cost_price, selling_price, reorder_level, active, on_hand |
| customers | id PK, name, mobile, address, type, created_at |
| sales | receipt_no PK, created_at, doc_date, username, customer_id, doc_type, doc_number, due_date, terms, tax_mode, discount_type, discount_value, discount, subtotal, tax_amount, total, balance_due, payment_status, payment_method (nullable), status, voided_at, voided_by, void_reason |
| sale_items | (receipt_no, line_no) PK, sku, name, description, qty, unit_price, line_total, tax_code, tax_amount, unit_cost |
| stock_in | id PK, created_at, sku, qty, unit_cost, supplier, username |
| stock_adjustments | id PK, created_at, sku, qty_change, reason, username |
| stock_movements | id, created_at, sku, qty_change, kind, ref_id, username |
| receipt_history | id, receipt_no, action (edit/void), edited_at, edited_by, reason, before jsonb |
| idempotency | (username, action, request_id) PK, result jsonb, created_at |

- `stock_movements` is an append-only ledger. A trigger updates `products.on_hand`, which has `CHECK (on_hand >= 0)`. Edits and voids add reversing rows.
- `discount_value` is what the user typed (amount or percent); `discount` is the peso result.
- Index sales by doc_date, customer and doc_type; items by SKU. Use `pg_trgm` for text search.
- IDs come from sequences: `AGC-1001` (receipts and invoices share it), `IN-1001`, `ADJ-1001`, `CUST-0001`. Gaps are acceptable.
- Each write is **one plpgsql function**, atomic in one round trip. Lock product rows in SKU order.

## 4. Business rules

### Sales receipts and invoices

- Document type: Sales Receipt (default) or Invoice.
- Document number: optional, up to 40 characters; defaults to the receipt number.
- `created_at` is the entry time and never changes. `doc_date` defaults to now, may be backdated, and drives all reports and date filters.
- 1 to 40 lines and 1 to 10,000 units per part, **both checked after merging duplicate SKUs**. Reject duplicates with different price or tax code.
- Admins may override unit price on new and edited documents. Encoders always get the catalog price, set server-side. Price is > 0 and <= 1,000,000.
- Line description defaults to the product name, maximum 200 characters.
- Lines need active products. An edit may keep inactive parts already on the document.
- Save `unit_cost` on each line at sale time; edits keep the original cost for existing lines.
- Stock can never go negative.
- Discount is a fixed amount or a percent, never negative. Encoder: less than subtotal. Admin: up to the subtotal.

### Payments and invoices

- Sales receipt: payment method Cash, GCash, Maya or Bank transfer; status Paid; balance 0.
- Invoice: no payment method; balance = total; Unpaid, or Paid if total is 0.
- Terms: Due on receipt (default), Net 7, Net 15, Net 30, Custom. A blank due date is derived from the terms. Due date must be on or after doc_date.
- The UI suggests Net 30 for resellers, Net 15 for mechanics, otherwise Due on receipt.
- **No payment recording in v1.** Overdue is derived: unpaid and due date before today.

### Tax (demo calculation, keep as is)

- Tax mode Non-VAT (default) or VAT 12%. Line tax code VAT (default) or Exempt.
- Under VAT, each VAT line's tax is 12% of the line total **before discount**, rounded per line.
- Total = subtotal - discount + tax.
- This is not verified for tax compliance. Keep the calculation in one place so it can change. Do not present printouts as official BIR documents.

### Edit and void

- Admin-only, with a reason of 3 to 160 characters and a before-snapshot.
- An edit returns old quantities to stock, then validates the new ones.
- Voiding restores stock and sets payment status Voided. Voided documents cannot be edited or voided again.

### Catalog, stock, customers

- Stock status: out (qty <= 0), low (qty <= reorder level), in stock. Inactive parts are hidden from encoders.
- Deliveries and adjustments are admin-only, for active parts. Delivery: qty 1 to 10,000, unit cost > 0, supplier 1 to 100 characters. It does not change cost price.
- Adjustment: non-zero, up to 10,000 either way, reason 3 to 160 characters.
- Customer types: walk-in, mechanic, reseller. Reject others. `WALK-IN` is permanent.
- Name 2 to 100 characters. Mobile optional, 7 to 30 of digits, spaces, `+ - ( )`, stored `N/A` if blank. Address optional, up to 200, stored `Not provided`.
- Spend, receipt count and last purchase exclude voided sales. AR balance is open invoice balances. History shows the latest 100, with voids marked.

### Writes

Every write requires a UUID `clientRequestId`. Keep successful results for 24 hours; a retry returns the same result and writes nothing.

## 5. Security and roles

- `DATABASE_URL` lives only in a Worker secret and gitignored `.dev.vars`.
- Username `^[a-z][a-z0-9._-]{1,31}$` (lowercased) and a 4 to 8 digit PIN. Verify with `pgcrypto` (`crypt`, `gen_salt('bf', 10)`). Five failures lock for 10 minutes.
- Session: random token in an `HttpOnly; Secure; SameSite=Strict` cookie, 6 hours. Store its hash. Re-check the user is active on every request.
- Parameterized queries only. Check `Origin` on writes. Seed PINs come from environment variables, not the old README.

Enforce in the API:

- Encoder: create receipts and invoices, view active products and stock movements, search and add customers, print the document just saved.
- Admin only: dashboard, Receipts and Invoices screens, audit snapshots, edit, void, stock changes, customer spend, AR, counts, last purchase and history.
- Encoders never receive cost, margin or profit, including through sorting.

## 6. API

| Route | Access |
| --- | --- |
| POST /api/auth/login, /logout; GET /api/auth/me | public / signed in |
| GET /api/products (query, category, brand, stock, sort, page, 30 or 50) | all |
| GET /api/customers (query, type, hideWalkIn, sort, page); POST | all, admin gets stats |
| GET /api/customers/:id/history | admin |
| POST /api/sales | all |
| GET /api/sales (text, docType, status, paymentStatus, payment, dates, sort, page, plus summary totals); GET /:receiptNo | admin |
| PUT /api/sales/:receiptNo; POST /:receiptNo/void | admin |
| POST /api/stock/receive, /api/stock/adjust | admin |
| GET /api/stock/movements | all |
| GET /api/dashboard | admin |

The movements screen shows only deliveries and adjustments, newest 80.

## 7. UI

Screens: sign in, Dashboard, Pricelist, Stocks, New receipt/invoice, Customers, Receipts, Invoices. Dialogs: edit, void, quick-add customer, purchase history. Keep Print/PDF for receipts and invoices.

Match `App.html` for columns, filters and sorting, and `Styles.html` for colours, light and dark mode and phone layout. Debounce search, lazy-load charts, show loading and error states, and disable save buttons while saving.

## 8. Dashboard

Match the old `buildWorkspaceSnapshot_` and `auditShop_`, computed in SQL using `doc_date`:

- This month's sales, receipts, units and average receipt, with change from last month.
- 24-month trend with 1M, 3M, 6M, 12M, YTD and custom periods.
- P&L: sales, cost of goods, gross profit, margin.
- Inventory: retail value, units, average retail, reorder exposure, potential margin, value by category.
- AR summary, payment mix (sales receipts only), void rate, adjustment count.
- Category sales, top 5 parts, up to 50 stock alerts, 6 recent documents.

Details:

- Voided documents are excluded from sales figures.
- Category and top-part revenue splits the discount across lines in centavos, remainder on the last line, excluding VAT.
- Headline sales include VAT; label which figures do. Gross profit is pre-VAT sales after discount minus cost. Show margin as the old app does (gross profit / headline sales).
- Line cost falls back to current product cost. A month with any missing cost has no gross profit.
- Copy the old rules that hide percentage changes on tiny baselines or changes over 500%.

## 9. Phases

1. **Scaffold.** Vite + Worker + `/api/health`; `.gitignore` covers `.dev.vars`, `.env*`, `.wrangler/`. Check: build and typecheck pass, health returns 200.
2. **Database.** Migrations and seed: 4,200 SKUs, 500 customers plus WALK-IN, about 6 months of sales ending yesterday (port `DemoData.gs`). Add demo invoices (some overdue), some VAT lines and a few voids. Check: clean migration; `on_hand` equals the ledger; nothing negative.
3. **Auth.** Check: lockout, expiry, deactivated user and encoder 403 tests.
4. **Read APIs.** Check: no cost or customer stats in encoder responses; review `EXPLAIN ANALYZE` on slow queries.
5. **Write APIs.** Port `tests/phase1-check.js`. Check: two sales of the last unit give one success; a repeated request ID writes once; failures leave no partial rows; VAT and discount examples match the old code.
6. **UI.** One screen per commit; dashboard last. Check: both roles at 375 px and desktop.
7. **Deploy demo.** Only after approval. Check: warm API p95 under 500 ms from the Philippines; record cold-start time.

## 10. Done

All checks pass, both roles match section 5, no secrets in git history, and the README covers setup, deploy, rollback, backup and restore.
