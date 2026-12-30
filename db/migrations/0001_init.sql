-- AGC Parts schema: initial database structure for Neon Postgres.
-- Money is numeric(12,2) in PHP; timestamps are timestamptz.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE SEQUENCE receipt_no_seq START WITH 1001;
CREATE SEQUENCE stock_in_seq START WITH 1001;
CREATE SEQUENCE stock_adjustment_seq START WITH 1001;
CREATE SEQUENCE customer_seq START WITH 1;

CREATE TABLE users (
  username text PRIMARY KEY
    CHECK (username ~ '^[a-z][a-z0-9._-]{1,31}$'),
  display_name text NOT NULL
    CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 60),
  role text NOT NULL
    CHECK (role IN ('admin', 'encoder')),
  pin_hash text NOT NULL
    CHECK (char_length(pin_hash) > 0),
  active boolean NOT NULL DEFAULT true,
  failed_attempts integer NOT NULL DEFAULT 0
    CHECK (failed_attempts >= 0),
  locked_until timestamptz
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  username text NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE products (
  sku text PRIMARY KEY
    CHECK (char_length(btrim(sku)) BETWEEN 1 AND 40),
  name text NOT NULL
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  category text NOT NULL
    CHECK (char_length(btrim(category)) > 0),
  brand text NOT NULL
    CHECK (char_length(btrim(brand)) > 0),
  models text NOT NULL
    CHECK (char_length(btrim(models)) > 0),
  cost_price numeric(12, 2) NOT NULL
    CHECK (cost_price >= 0),
  selling_price numeric(12, 2) NOT NULL
    CHECK (selling_price > 0 AND selling_price <= 1000000),
  reorder_level integer NOT NULL DEFAULT 0
    CHECK (reorder_level >= 0),
  active boolean NOT NULL DEFAULT true,
  on_hand integer NOT NULL DEFAULT 0
    CHECK (on_hand >= 0)
);

CREATE TABLE customers (
  id text PRIMARY KEY
    CHECK (id ~ '^(WALK-IN|CUST-[0-9]{4,})$'),
  name text NOT NULL
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  mobile text NOT NULL DEFAULT 'N/A'
    CHECK (mobile = 'N/A' OR mobile ~ '^[0-9 +()\-]{7,30}$'),
  address text NOT NULL DEFAULT 'Not provided'
    CHECK (char_length(btrim(address)) BETWEEN 1 AND 200),
  type text NOT NULL
    CHECK (type IN ('walk-in', 'mechanic', 'reseller')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sales (
  receipt_no text PRIMARY KEY
    CHECK (receipt_no ~ '^AGC-[0-9]{1,12}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  doc_date timestamptz NOT NULL DEFAULT now(),
  username text NOT NULL REFERENCES users(username),
  customer_id text NOT NULL REFERENCES customers(id),
  doc_type text NOT NULL DEFAULT 'Sales Receipt'
    CHECK (doc_type IN ('Sales Receipt', 'Invoice')),
  doc_number text NOT NULL
    CHECK (char_length(btrim(doc_number)) BETWEEN 1 AND 40),
  due_date timestamptz,
  terms text NOT NULL DEFAULT 'Due on receipt'
    CHECK (char_length(terms) <= 40),
  tax_mode text NOT NULL DEFAULT 'Non-VAT'
    CHECK (tax_mode IN ('Non-VAT', 'VAT')),
  discount_type text NOT NULL DEFAULT 'amount'
    CHECK (discount_type IN ('amount', 'percent')),
  discount_value numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (discount_value >= 0),
  discount numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (discount >= 0),
  subtotal numeric(12, 2) NOT NULL
    CHECK (subtotal >= 0),
  tax_amount numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (tax_amount >= 0),
  total numeric(12, 2) NOT NULL
    CHECK (total >= 0),
  balance_due numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (balance_due >= 0),
  payment_status text NOT NULL
    CHECK (payment_status IN ('Paid', 'Unpaid', 'Voided')),
  payment_method text
    CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'GCash', 'Maya', 'Bank transfer')),
  status text NOT NULL DEFAULT 'Completed'
    CHECK (status IN ('Completed', 'Voided')),
  voided_at timestamptz,
  voided_by text REFERENCES users(username),
  void_reason text,
  CHECK (
    (doc_type = 'Invoice' AND payment_method IS NULL)
    OR (doc_type = 'Sales Receipt' AND payment_method IS NOT NULL)
  ),
  CHECK ((status = 'Voided') = (payment_status = 'Voided')),
  CHECK (
    (status = 'Completed' AND voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
    OR (
      status = 'Voided'
      AND voided_at IS NOT NULL
      AND voided_by IS NOT NULL
      AND char_length(void_reason) BETWEEN 3 AND 160
    )
  )
);

CREATE TABLE sale_items (
  receipt_no text NOT NULL REFERENCES sales(receipt_no) ON DELETE CASCADE,
  line_no integer NOT NULL
    CHECK (line_no >= 1 AND line_no <= 40),
  sku text NOT NULL REFERENCES products(sku),
  name text NOT NULL
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  description text NOT NULL
    CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  qty integer NOT NULL
    CHECK (qty >= 1 AND qty <= 10000),
  unit_price numeric(12, 2) NOT NULL
    CHECK (unit_price > 0 AND unit_price <= 1000000),
  line_total numeric(12, 2) NOT NULL
    CHECK (line_total >= 0),
  tax_code text NOT NULL DEFAULT 'VAT'
    CHECK (tax_code IN ('VAT', 'Exempt')),
  tax_amount numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (tax_amount >= 0),
  unit_cost numeric(12, 2) NOT NULL DEFAULT 0
    CHECK (unit_cost >= 0),
  PRIMARY KEY (receipt_no, line_no)
);

CREATE TABLE stock_in (
  id text PRIMARY KEY
    CHECK (id ~ '^IN-[0-9]{4,}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  sku text NOT NULL REFERENCES products(sku),
  qty integer NOT NULL
    CHECK (qty >= 1 AND qty <= 10000),
  unit_cost numeric(12, 2) NOT NULL
    CHECK (unit_cost > 0),
  supplier text NOT NULL
    CHECK (char_length(btrim(supplier)) BETWEEN 1 AND 100),
  username text NOT NULL REFERENCES users(username)
);

CREATE TABLE stock_adjustments (
  id text PRIMARY KEY
    CHECK (id ~ '^ADJ-[0-9]{4,}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  sku text NOT NULL REFERENCES products(sku),
  qty_change integer NOT NULL
    CHECK (qty_change <> 0 AND abs(qty_change) <= 10000),
  reason text NOT NULL
    CHECK (char_length(btrim(reason)) BETWEEN 3 AND 160),
  username text NOT NULL REFERENCES users(username)
);

CREATE TABLE stock_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  sku text NOT NULL REFERENCES products(sku),
  qty_change integer NOT NULL
    CHECK (qty_change <> 0),
  kind text NOT NULL
    CHECK (kind IN ('stock_in', 'adjustment', 'sale', 'edit_return', 'edit_sale', 'void_return')),
  ref_id text NOT NULL,
  username text NOT NULL REFERENCES users(username)
);

CREATE TABLE receipt_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  receipt_no text NOT NULL REFERENCES sales(receipt_no) ON DELETE CASCADE,
  action text NOT NULL
    CHECK (action IN ('edit', 'void')),
  edited_at timestamptz NOT NULL DEFAULT now(),
  edited_by text NOT NULL REFERENCES users(username),
  reason text NOT NULL
    CHECK (char_length(btrim(reason)) BETWEEN 3 AND 160),
  before jsonb NOT NULL
    CHECK (jsonb_typeof(before) = 'object')
);

CREATE TABLE idempotency (
  username text NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  action text NOT NULL,
  request_id uuid NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (username, action, request_id)
);

-- Keep products.on_hand in sync with the append-only stock ledger.
CREATE FUNCTION apply_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE products
     SET on_hand = on_hand + NEW.qty_change
   WHERE sku = NEW.sku;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown SKU % in stock movement', NEW.sku;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER stock_movements_apply
AFTER INSERT ON stock_movements
FOR EACH ROW
EXECUTE FUNCTION apply_stock_movement();

CREATE FUNCTION forbid_stock_movement_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements is append-only';
END;
$$;

CREATE TRIGGER stock_movements_no_update_delete
BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW
EXECUTE FUNCTION forbid_stock_movement_change();

-- Query indexes.
CREATE INDEX sessions_username_idx ON sessions (username);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE INDEX products_category_idx ON products (category);
CREATE INDEX products_brand_idx ON products (brand);
CREATE INDEX products_active_idx ON products (active);
CREATE INDEX products_sku_trgm_idx ON products USING gin (sku gin_trgm_ops);
CREATE INDEX products_name_trgm_idx ON products USING gin (name gin_trgm_ops);
CREATE INDEX products_brand_trgm_idx ON products USING gin (brand gin_trgm_ops);
CREATE INDEX products_models_trgm_idx ON products USING gin (models gin_trgm_ops);

CREATE INDEX customers_type_idx ON customers (type);
CREATE INDEX customers_name_trgm_idx ON customers USING gin (name gin_trgm_ops);
CREATE INDEX customers_mobile_trgm_idx ON customers USING gin (mobile gin_trgm_ops);
CREATE INDEX customers_address_trgm_idx ON customers USING gin (address gin_trgm_ops);

CREATE INDEX sales_doc_date_idx ON sales (doc_date DESC);
CREATE INDEX sales_customer_id_idx ON sales (customer_id, doc_date DESC);
CREATE INDEX sales_doc_type_idx ON sales (doc_type, doc_date DESC);
CREATE INDEX sales_status_idx ON sales (status);
CREATE INDEX sales_payment_status_idx ON sales (payment_status);
CREATE INDEX sales_due_date_idx ON sales (due_date) WHERE doc_type = 'Invoice' AND status = 'Completed';
CREATE INDEX sales_receipt_no_trgm_idx ON sales USING gin (receipt_no gin_trgm_ops);
CREATE INDEX sales_doc_number_trgm_idx ON sales USING gin (doc_number gin_trgm_ops);

CREATE INDEX sale_items_sku_idx ON sale_items (sku);

CREATE INDEX stock_in_created_at_idx ON stock_in (created_at DESC);
CREATE INDEX stock_in_sku_idx ON stock_in (sku);
CREATE INDEX stock_adjustments_created_at_idx ON stock_adjustments (created_at DESC);
CREATE INDEX stock_adjustments_sku_idx ON stock_adjustments (sku);
CREATE INDEX stock_movements_sku_created_idx ON stock_movements (sku, created_at, id);
CREATE INDEX stock_movements_created_at_idx ON stock_movements (created_at DESC, id DESC);
CREATE INDEX stock_movements_ref_idx ON stock_movements (ref_id);

CREATE INDEX receipt_history_receipt_idx ON receipt_history (receipt_no, edited_at DESC);
CREATE INDEX idempotency_created_at_idx ON idempotency (created_at);
