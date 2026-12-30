-- Atomic write operations for sales and stock.
-- Each function is one plpgsql transaction, called in a single round trip.
-- Product rows are locked in SKU order to prevent deadlocks.

SET search_path = public, pg_temp;

-- ---------------------------------------------------------------------------
-- sales_create: create a new sales receipt or invoice.
-- ---------------------------------------------------------------------------
CREATE FUNCTION sales_create(
  p_username text,
  p_client_request_id uuid,
  p_customer_id text,
  p_doc_type text DEFAULT 'Sales Receipt',
  p_doc_number text DEFAULT NULL,
  p_doc_date timestamptz DEFAULT NULL,
  p_terms text DEFAULT 'Due on receipt',
  p_due_date timestamptz DEFAULT NULL,
  p_tax_mode text DEFAULT 'Non-VAT',
  p_discount_type text DEFAULT 'amount',
  p_discount_value numeric(12,2) DEFAULT 0,
  p_payment_method text DEFAULT NULL,
  p_lines jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_receipt_no text,
  out_doc_number text,
  out_doc_date text,
  out_subtotal numeric(12,2),
  out_discount numeric(12,2),
  out_tax_amount numeric(12,2),
  out_total numeric(12,2),
  out_balance_due numeric(12,2),
  out_payment_status text,
  out_payment_method text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role text;
  v_receipt_no text;
  v_doc_number text;
  v_doc_date timestamptz;
  v_due_date timestamptz;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_tax_amount numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_balance_due numeric(12,2) := 0;
  v_payment_status text;
  v_payment_method text;
  v_existing jsonb;
  v_line_count int := 0;
  v_sku text;
  v_qty int;
  v_unit_price numeric(12,2);
  v_catalog_price numeric(12,2);
  v_unit_cost numeric(12,2);
  v_product_active boolean;
  v_line_rec record;
  v_line_total numeric(12,2);
  v_line_tax numeric(12,2);
  v_line_name text;
  v_line_tax_code text;
  v_on_hand int;
  v_line_skus text[];
  v_line_qtys int[];
  v_line_prices numeric(12,2)[];
  v_line_costs numeric(12,2)[];
  v_line_tax_codes text[];
  v_line_names text[];
  v_line_descriptions text[];
  v_line_totals numeric(12,2)[];
  v_line_taxes numeric(12,2)[];
  v_ok boolean := true;
  v_reason text := NULL;
BEGIN
  -- 1. Idempotency check.
  IF v_ok THEN
    SELECT result INTO v_existing
      FROM idempotency
     WHERE username = p_username
       AND action = 'sales_create'
       AND request_id = p_client_request_id;

    IF v_existing IS NOT NULL THEN
      out_ok := (v_existing->>'ok')::boolean;
      out_reason := v_existing->>'reason';
      out_receipt_no := v_existing->>'receipt_no';
      out_doc_number := v_existing->>'doc_number';
      out_doc_date := v_existing->>'doc_date';
      out_subtotal := (v_existing->>'subtotal')::numeric(12,2);
      out_discount := (v_existing->>'discount')::numeric(12,2);
      out_tax_amount := (v_existing->>'tax_amount')::numeric(12,2);
      out_total := (v_existing->>'total')::numeric(12,2);
      out_balance_due := (v_existing->>'balance_due')::numeric(12,2);
      out_payment_status := v_existing->>'payment_status';
      out_payment_method := v_existing->>'payment_method';
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  -- 2. Load and lock the user row.
  IF v_ok THEN
    SELECT * INTO v_user
      FROM users
     WHERE username = p_username
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'User not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_user.active THEN
      v_ok := false;
      v_reason := 'User is deactivated.';
    END IF;
    v_role := v_user.role;
  END IF;

  -- 3. Validate customer exists.
  IF v_ok THEN
    IF NOT EXISTS (SELECT 1 FROM customers WHERE id = p_customer_id) THEN
      v_ok := false;
      v_reason := 'Customer not found.';
    END IF;
  END IF;

  -- 4. Validate document type.
  IF v_ok THEN
    IF p_doc_type NOT IN ('Sales Receipt', 'Invoice') THEN
      v_ok := false;
      v_reason := 'Invalid document type.';
    END IF;
  END IF;

  -- 5. Validate payment method by document type.
  IF v_ok THEN
    IF p_doc_type = 'Sales Receipt' THEN
      IF p_payment_method NOT IN ('Cash', 'GCash', 'Maya', 'Bank transfer') THEN
        v_ok := false;
        v_reason := 'Sales receipts require a payment method: Cash, GCash, Maya, or Bank transfer.';
      END IF;
    ELSE
      IF p_payment_method IS NOT NULL THEN
        v_ok := false;
        v_reason := 'Invoices must not have a payment method.';
      END IF;
    END IF;
  END IF;

  -- 6. Validate tax mode.
  IF v_ok THEN
    IF p_tax_mode NOT IN ('Non-VAT', 'VAT') THEN
      v_ok := false;
      v_reason := 'Invalid tax mode.';
    END IF;
  END IF;

  -- 7. Validate discount type.
  IF v_ok THEN
    IF p_discount_type NOT IN ('amount', 'percent') THEN
      v_ok := false;
      v_reason := 'Invalid discount type.';
    END IF;
  END IF;

  -- 8. Document date defaults to now.
  IF v_ok THEN
    v_doc_date := COALESCE(p_doc_date, now());
  END IF;

  -- 9. Due date.
  IF v_ok THEN
    IF p_due_date IS NOT NULL THEN
      v_due_date := p_due_date;
      IF v_due_date < v_doc_date THEN
        v_ok := false;
        v_reason := 'Due date must be on or after the document date.';
      END IF;
    ELSE
      CASE p_terms
        WHEN 'Due on receipt' THEN v_due_date := v_doc_date;
        WHEN 'Net 7' THEN v_due_date := v_doc_date + interval '7 days';
        WHEN 'Net 15' THEN v_due_date := v_doc_date + interval '15 days';
        WHEN 'Net 30' THEN v_due_date := v_doc_date + interval '30 days';
        WHEN 'Custom' THEN
          v_ok := false;
          v_reason := 'Due date is required for custom terms.';
        ELSE
          v_ok := false;
          v_reason := 'Invalid terms.';
      END CASE;
    END IF;
  END IF;

  -- 10. Validate line input.
  IF v_ok THEN
    IF jsonb_typeof(p_lines) <> 'array' THEN
      v_ok := false;
      v_reason := 'Lines must be an array.';
    ELSIF jsonb_array_length(p_lines) = 0 THEN
      v_ok := false;
      v_reason := 'At least one line is required.';
    ELSIF jsonb_array_length(p_lines) > 40 THEN
      v_ok := false;
      v_reason := 'Maximum 40 lines allowed.';
    END IF;
  END IF;

  -- 11. Generate receipt number.
  IF v_ok THEN
    SELECT 'AGC-' || nextval('receipt_no_seq') INTO v_receipt_no;
    v_doc_number := COALESCE(p_doc_number, v_receipt_no);
  END IF;

  -- 12. Merge lines by SKU, lock products in SKU order, validate and price.
  IF v_ok THEN
    v_line_count := 0;

    FOR v_line_rec IN
      SELECT
        (elem ->> 'sku') AS sku,
        SUM((elem ->> 'qty')::int) AS total_qty,
        MAX((elem ->> 'unit_price')::numeric) AS unit_price,
        COUNT(DISTINCT (elem ->> 'unit_price')) AS price_count,
        COUNT(DISTINCT (elem ->> 'tax_code')) AS tax_code_count,
        COALESCE(MAX(NULLIF(elem ->> 'tax_code', '')), 'VAT') AS tax_code,
        COALESCE(MAX(NULLIF(elem ->> 'description', '')), '') AS description
      FROM jsonb_array_elements(p_lines) AS elem
      GROUP BY (elem ->> 'sku')
      ORDER BY (elem ->> 'sku')
    LOOP
      IF v_line_rec.price_count > 1 OR v_line_rec.tax_code_count > 1 THEN
        v_ok := false;
        v_reason := 'Duplicate SKU ' || v_line_rec.sku || ' has conflicting price or tax code.';
        EXIT;
      END IF;

      v_sku := v_line_rec.sku;
      v_qty := v_line_rec.total_qty;

      IF v_qty < 1 OR v_qty > 10000 THEN
        v_ok := false;
        v_reason := 'Quantity per part must be between 1 and 10,000 after merging duplicate SKUs.';
        EXIT;
      END IF;

      SELECT p.active, p.selling_price, p.cost_price, p.on_hand, p.name
        INTO v_product_active, v_catalog_price, v_unit_cost, v_on_hand, v_line_name
        FROM products p
       WHERE p.sku = v_sku
         FOR UPDATE;

      IF NOT FOUND THEN
        v_ok := false;
        v_reason := 'Product not found: ' || v_sku;
        EXIT;
      END IF;

      IF v_role = 'encoder' AND NOT v_product_active THEN
        v_ok := false;
        v_reason := 'Product is inactive: ' || v_sku;
        EXIT;
      END IF;

      IF v_role = 'admin' AND v_line_rec.unit_price IS NOT NULL THEN
        v_unit_price := v_line_rec.unit_price;
        IF v_unit_price <= 0 OR v_unit_price > 1000000 THEN
          v_ok := false;
          v_reason := 'Unit price must be greater than 0 and at most 1,000,000.';
          EXIT;
        END IF;
      ELSE
        v_unit_price := v_catalog_price;
      END IF;

      v_line_tax_code := v_line_rec.tax_code;
      v_line_total := round(v_qty * v_unit_price::numeric, 2);
      IF p_tax_mode = 'VAT' AND v_line_tax_code = 'VAT' THEN
        v_line_tax := round(v_line_total * 0.12, 2);
      ELSE
        v_line_tax := 0;
      END IF;

      IF v_on_hand < v_qty THEN
        v_ok := false;
        v_reason := 'Insufficient stock for ' || v_sku || ' (on hand: ' || v_on_hand || ').';
        EXIT;
      END IF;

      v_line_count := v_line_count + 1;
      v_line_skus[v_line_count] := v_sku;
      v_line_qtys[v_line_count] := v_qty;
      v_line_prices[v_line_count] := v_unit_price;
      v_line_costs[v_line_count] := v_unit_cost;
      v_line_tax_codes[v_line_count] := v_line_tax_code;
      v_line_names[v_line_count] := v_line_name;
      v_line_descriptions[v_line_count] := v_line_rec.description;
      v_line_totals[v_line_count] := v_line_total;
      v_line_taxes[v_line_count] := v_line_tax;

      v_subtotal := v_subtotal + v_line_total;
      v_tax_amount := v_tax_amount + v_line_tax;
    END LOOP;
  END IF;

  -- 13. Line count after merge must be 1 to 40.
  IF v_ok THEN
    IF v_line_count < 1 OR v_line_count > 40 THEN
      v_ok := false;
      v_reason := 'Line count must be between 1 and 40 after merging duplicate SKUs.';
    END IF;
  END IF;

  -- 14. Calculate discount.
  IF v_ok THEN
    IF p_discount_type = 'amount' THEN
      v_discount := p_discount_value;
    ELSE
      v_discount := round(v_subtotal * p_discount_value / 100, 2);
    END IF;

    IF v_discount < 0 THEN
      v_ok := false;
      v_reason := 'Discount cannot be negative.';
    END IF;
  END IF;

  IF v_ok THEN
    IF v_role = 'encoder' AND v_discount >= v_subtotal THEN
      v_ok := false;
      v_reason := 'Encoder discount must be less than subtotal.';
    END IF;
  END IF;

  IF v_ok THEN
    IF v_role = 'admin' AND v_discount > v_subtotal THEN
      v_ok := false;
      v_reason := 'Admin discount cannot exceed subtotal.';
    END IF;
  END IF;

  -- 15. Total = subtotal - discount + tax.
  IF v_ok THEN
    v_total := round(v_subtotal - v_discount + v_tax_amount, 2);
  END IF;

  -- 16. Payment status and method by document type.
  IF v_ok THEN
    IF p_doc_type = 'Sales Receipt' THEN
      v_payment_status := 'Paid';
      v_balance_due := 0;
      v_payment_method := COALESCE(p_payment_method, 'Cash');
    ELSE
      v_payment_status := CASE WHEN v_total = 0 THEN 'Paid' ELSE 'Unpaid' END;
      v_balance_due := v_total;
      v_payment_method := NULL;
    END IF;
  END IF;

  -- 17. Insert the sale.
  IF v_ok THEN
    INSERT INTO sales (
      receipt_no, created_at, doc_date, username, customer_id, doc_type,
      doc_number, due_date, terms, tax_mode, discount_type, discount_value,
      discount, subtotal, tax_amount, total, balance_due,
      payment_status, payment_method, status
    ) VALUES (
      v_receipt_no, now(), v_doc_date, p_username, p_customer_id, p_doc_type,
      v_doc_number, v_due_date, p_terms, p_tax_mode, p_discount_type,
      p_discount_value, v_discount, v_subtotal, v_tax_amount, v_total,
      v_balance_due, v_payment_status, v_payment_method, 'Completed'
    );
  END IF;

  -- 18. Insert sale items and stock movements.
  IF v_ok THEN
    FOR i IN 1..v_line_count LOOP
      INSERT INTO sale_items (
        receipt_no, line_no, sku, name, description, qty, unit_price,
        line_total, tax_code, tax_amount, unit_cost
      ) VALUES (
        v_receipt_no, i, v_line_skus[i], v_line_names[i],
        COALESCE(NULLIF(v_line_descriptions[i], ''), v_line_names[i]),
        v_line_qtys[i], v_line_prices[i],
        v_line_totals[i], v_line_tax_codes[i], v_line_taxes[i],
        v_line_costs[i]
      );

      INSERT INTO stock_movements (
        created_at, sku, qty_change, kind, ref_id, username
      ) VALUES (
        now(), v_line_skus[i], -v_line_qtys[i], 'sale', v_receipt_no, p_username
      );
    END LOOP;
  END IF;

  -- 19. Record idempotency result.
  IF v_ok THEN
    INSERT INTO idempotency (
      username, action, request_id, result
    ) VALUES (
      p_username, 'sales_create', p_client_request_id,
      jsonb_build_object(
        'ok', true,
        'reason', NULL,
        'receipt_no', v_receipt_no,
        'doc_number', v_doc_number,
        'doc_date', to_char(v_doc_date AT TIME ZONE 'Asia/Manila', 'DD Mon YYYY, HH12:MI AM'),
        'subtotal', v_subtotal,
        'discount', v_discount,
        'tax_amount', v_tax_amount,
        'total', v_total,
        'balance_due', v_balance_due,
        'payment_status', v_payment_status,
        'payment_method', v_payment_method
      )
    ) ON CONFLICT (username, action, request_id) DO NOTHING;
  END IF;

  -- 20. Return result.
  out_ok := v_ok;
  out_reason := v_reason;
  out_receipt_no := v_receipt_no;
  out_doc_number := v_doc_number;
  out_doc_date := CASE WHEN v_ok THEN to_char(v_doc_date AT TIME ZONE 'Asia/Manila', 'DD Mon YYYY, HH12:MI AM') ELSE NULL END;
  out_subtotal := v_subtotal;
  out_discount := v_discount;
  out_tax_amount := v_tax_amount;
  out_total := v_total;
  out_balance_due := v_balance_due;
  out_payment_status := v_payment_status;
  out_payment_method := v_payment_method;
  RETURN QUERY SELECT
    out_ok, out_reason, out_receipt_no, out_doc_number, out_doc_date,
    out_subtotal, out_discount, out_tax_amount, out_total,
    out_balance_due, out_payment_status, out_payment_method;
END;
$$;

-- ---------------------------------------------------------------------------
-- sales_void: void a completed sale (admin only).
-- Restores stock, sets status/payment_status to Voided, records before snapshot.
-- ---------------------------------------------------------------------------
CREATE FUNCTION sales_void(
  p_username text,
  p_client_request_id uuid,
  p_receipt_no text,
  p_reason text
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_receipt_no text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role text;
  v_sale record;
  v_line_rec record;
  v_existing jsonb;
  v_before jsonb;
  v_ok boolean := true;
  v_reason text := NULL;
BEGIN
  -- 1. Idempotency check.
  IF v_ok THEN
    SELECT result INTO v_existing
      FROM idempotency
     WHERE username = p_username
       AND action = 'sales_void'
       AND request_id = p_client_request_id;

    IF v_existing IS NOT NULL THEN
      out_ok := (v_existing->>'ok')::boolean;
      out_reason := v_existing->>'reason';
      out_receipt_no := v_existing->>'receipt_no';
      RETURN QUERY SELECT out_ok, out_reason, out_receipt_no;
      RETURN;
    END IF;
  END IF;

  -- 2. Load and lock user (must be admin).
  IF v_ok THEN
    SELECT * INTO v_user
      FROM users
     WHERE username = p_username
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'User not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_user.active THEN
      v_ok := false;
      v_reason := 'User is deactivated.';
    END IF;
    v_role := v_user.role;
  END IF;

  IF v_ok THEN
    IF v_role <> 'admin' THEN
      v_ok := false;
      v_reason := 'Admin only.';
    END IF;
  END IF;

  -- 3. Validate reason length.
  IF v_ok THEN
    IF char_length(trim(p_reason)) < 3 OR char_length(trim(p_reason)) > 160 THEN
      v_ok := false;
      v_reason := 'Reason must be between 3 and 160 characters.';
    END IF;
  END IF;

  -- 4. Load and lock the sale.
  IF v_ok THEN
    SELECT * INTO v_sale
      FROM sales
     WHERE receipt_no = p_receipt_no
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'Receipt not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF v_sale.status = 'Voided' OR v_sale.payment_status = 'Voided' THEN
      v_ok := false;
      v_reason := 'Receipt is already voided.';
    END IF;
  END IF;

  -- 5. Before snapshot.
  IF v_ok THEN
    v_before := jsonb_build_object(
      'receipt_no', v_sale.receipt_no,
      'created_at', v_sale.created_at,
      'doc_date', v_sale.doc_date,
      'customer_id', v_sale.customer_id,
      'doc_type', v_sale.doc_type,
      'doc_number', v_sale.doc_number,
      'due_date', v_sale.due_date,
      'terms', v_sale.terms,
      'tax_mode', v_sale.tax_mode,
      'discount_type', v_sale.discount_type,
      'discount_value', v_sale.discount_value,
      'discount', v_sale.discount,
      'subtotal', v_sale.subtotal,
      'tax_amount', v_sale.tax_amount,
      'total', v_sale.total,
      'balance_due', v_sale.balance_due,
      'payment_status', v_sale.payment_status,
      'payment_method', v_sale.payment_method,
      'status', v_sale.status,
      'items', (
        SELECT jsonb_agg(jsonb_build_object(
          'line_no', i.line_no,
          'sku', i.sku,
          'name', i.name,
          'description', i.description,
          'qty', i.qty,
          'unit_price', i.unit_price,
          'line_total', i.line_total,
          'tax_code', i.tax_code,
          'tax_amount', i.tax_amount,
          'unit_cost', i.unit_cost
        ) ORDER BY i.line_no)
        FROM sale_items i
        WHERE i.receipt_no = v_sale.receipt_no
      )
    );
  END IF;

  -- 6. Restore stock.
  IF v_ok THEN
    FOR v_line_rec IN
      SELECT sku, qty FROM sale_items WHERE receipt_no = v_sale.receipt_no
    LOOP
      INSERT INTO stock_movements (
        created_at, sku, qty_change, kind, ref_id, username
      ) VALUES (
        now(), v_line_rec.sku, v_line_rec.qty, 'void_return', v_sale.receipt_no, p_username
      );
    END LOOP;
  END IF;

  -- 7. Void the sale.
  IF v_ok THEN
    UPDATE sales
       SET status = 'Voided',
           payment_status = 'Voided',
           voided_at = now(),
           voided_by = p_username,
           void_reason = p_reason
     WHERE receipt_no = v_sale.receipt_no;
  END IF;

  -- 8. Receipt history snapshot.
  IF v_ok THEN
    INSERT INTO receipt_history (
      receipt_no, action, edited_at, edited_by, reason, before
    ) VALUES (
      v_sale.receipt_no, 'void', now(), p_username, p_reason, v_before
    );
  END IF;

  -- 9. Idempotency result.
  IF v_ok THEN
    INSERT INTO idempotency (
      username, action, request_id, result
    ) VALUES (
      p_username, 'sales_void', p_client_request_id,
      jsonb_build_object(
        'ok', true,
        'reason', NULL,
        'receipt_no', v_sale.receipt_no
      )
    ) ON CONFLICT (username, action, request_id) DO NOTHING;
  END IF;

  -- 10. Return.
  out_ok := v_ok;
  out_reason := v_reason;
  out_receipt_no := v_sale.receipt_no;
  RETURN QUERY SELECT out_ok, out_reason, out_receipt_no;
END;
$$;

-- ---------------------------------------------------------------------------
-- stock_receive: receive stock into inventory (admin only).
-- ---------------------------------------------------------------------------
CREATE FUNCTION stock_receive(
  p_username text,
  p_client_request_id uuid,
  p_sku text,
  p_qty int,
  p_unit_cost numeric(12,2),
  p_supplier text
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_id text,
  out_qty int,
  out_unit_cost numeric(12,2),
  out_supplier text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role text;
  v_id text;
  v_product record;
  v_existing jsonb;
  v_ok boolean := true;
  v_reason text := NULL;
BEGIN
  -- 1. Idempotency check.
  IF v_ok THEN
    SELECT result INTO v_existing
      FROM idempotency
     WHERE username = p_username
       AND action = 'stock_receive'
       AND request_id = p_client_request_id;

    IF v_existing IS NOT NULL THEN
      out_ok := (v_existing->>'ok')::boolean;
      out_reason := v_existing->>'reason';
      out_id := v_existing->>'id';
      out_qty := (v_existing->>'qty')::int;
      out_unit_cost := (v_existing->>'unit_cost')::numeric(12,2);
      out_supplier := v_existing->>'supplier';
      RETURN QUERY SELECT out_ok, out_reason, out_id, out_qty, out_unit_cost, out_supplier;
      RETURN;
    END IF;
  END IF;

  -- 2. Load and lock user (must be admin).
  IF v_ok THEN
    SELECT * INTO v_user
      FROM users
     WHERE username = p_username
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'User not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_user.active THEN
      v_ok := false;
      v_reason := 'User is deactivated.';
    END IF;
    v_role := v_user.role;
  END IF;

  IF v_ok THEN
    IF v_role <> 'admin' THEN
      v_ok := false;
      v_reason := 'Admin only.';
    END IF;
  END IF;

  -- 3. Validate inputs.
  IF v_ok THEN
    IF p_qty < 1 OR p_qty > 10000 THEN
      v_ok := false;
      v_reason := 'Quantity must be between 1 and 10,000.';
    END IF;
  END IF;

  IF v_ok THEN
    IF p_unit_cost <= 0 THEN
      v_ok := false;
      v_reason := 'Unit cost must be greater than 0.';
    END IF;
  END IF;

  IF v_ok THEN
    IF char_length(trim(p_supplier)) < 1 OR char_length(trim(p_supplier)) > 100 THEN
      v_ok := false;
      v_reason := 'Supplier must be between 1 and 100 characters.';
    END IF;
  END IF;

  -- 4. Lock product row.
  IF v_ok THEN
    SELECT * INTO v_product
      FROM products
     WHERE sku = p_sku
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'Product not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_product.active THEN
      v_ok := false;
      v_reason := 'Product is inactive.';
    END IF;
  END IF;

  -- 5. Generate ID and insert stock_in.
  IF v_ok THEN
    SELECT 'IN-' || nextval('stock_in_seq') INTO v_id;

    INSERT INTO stock_in (id, sku, qty, unit_cost, supplier, username)
    VALUES (v_id, p_sku, p_qty, p_unit_cost, trim(p_supplier), p_username);

    INSERT INTO stock_movements (
      created_at, sku, qty_change, kind, ref_id, username
    ) VALUES (
      now(), p_sku, p_qty, 'stock_in', v_id, p_username
    );
  END IF;

  -- 6. Idempotency result.
  IF v_ok THEN
    INSERT INTO idempotency (
      username, action, request_id, result
    ) VALUES (
      p_username, 'stock_receive', p_client_request_id,
      jsonb_build_object(
        'ok', true,
        'reason', NULL,
        'id', v_id,
        'qty', p_qty,
        'unit_cost', p_unit_cost,
        'supplier', trim(p_supplier)
      )
    ) ON CONFLICT (username, action, request_id) DO NOTHING;
  END IF;

  -- 7. Return.
  out_ok := v_ok;
  out_reason := v_reason;
  out_id := v_id;
  out_qty := p_qty;
  out_unit_cost := p_unit_cost;
  out_supplier := trim(p_supplier);
  RETURN QUERY SELECT out_ok, out_reason, out_id, out_qty, out_unit_cost, out_supplier;
END;
$$;

-- ---------------------------------------------------------------------------
-- stock_adjust: adjust inventory quantity (admin only).
-- ---------------------------------------------------------------------------
CREATE FUNCTION stock_adjust(
  p_username text,
  p_client_request_id uuid,
  p_sku text,
  p_qty_change int,
  p_reason text
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_id text,
  out_qty_change int,
  out_reason_out text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role text;
  v_id text;
  v_product record;
  v_existing jsonb;
  v_new_on_hand int;
  v_ok boolean := true;
  v_reason text := NULL;
BEGIN
  -- 1. Idempotency check.
  IF v_ok THEN
    SELECT result INTO v_existing
      FROM idempotency
     WHERE username = p_username
       AND action = 'stock_adjust'
       AND request_id = p_client_request_id;

    IF v_existing IS NOT NULL THEN
      out_ok := (v_existing->>'ok')::boolean;
      out_reason := v_existing->>'reason';
      out_id := v_existing->>'id';
      out_qty_change := (v_existing->>'qty_change')::int;
      out_reason_out := v_existing->>'reason_out';
      RETURN QUERY SELECT out_ok, out_reason, out_id, out_qty_change, out_reason_out;
      RETURN;
    END IF;
  END IF;

  -- 2. Load and lock user (must be admin).
  IF v_ok THEN
    SELECT * INTO v_user
      FROM users
     WHERE username = p_username
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'User not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_user.active THEN
      v_ok := false;
      v_reason := 'User is deactivated.';
    END IF;
    v_role := v_user.role;
  END IF;

  IF v_ok THEN
    IF v_role <> 'admin' THEN
      v_ok := false;
      v_reason := 'Admin only.';
    END IF;
  END IF;

  -- 3. Validate inputs.
  IF v_ok THEN
    IF p_qty_change = 0 OR abs(p_qty_change) > 10000 THEN
      v_ok := false;
      v_reason := 'Quantity change must be non-zero and within +/-10,000.';
    END IF;
  END IF;

  IF v_ok THEN
    IF char_length(trim(p_reason)) < 3 OR char_length(trim(p_reason)) > 160 THEN
      v_ok := false;
      v_reason := 'Reason must be between 3 and 160 characters.';
    END IF;
  END IF;

  -- 4. Lock product row.
  IF v_ok THEN
    SELECT * INTO v_product
      FROM products
     WHERE sku = p_sku
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'Product not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_product.active THEN
      v_ok := false;
      v_reason := 'Product is inactive.';
    END IF;
  END IF;

  -- 5. Check stock would not go negative.
  IF v_ok THEN
    v_new_on_hand := v_product.on_hand + p_qty_change;
    IF v_new_on_hand < 0 THEN
      v_ok := false;
      v_reason := 'Stock cannot go negative.';
    END IF;
  END IF;

  -- 6. Generate ID and insert stock_adjustment.
  IF v_ok THEN
    SELECT 'ADJ-' || nextval('stock_adjustment_seq') INTO v_id;

    INSERT INTO stock_adjustments (id, sku, qty_change, reason, username)
    VALUES (v_id, p_sku, p_qty_change, trim(p_reason), p_username);

    INSERT INTO stock_movements (
      created_at, sku, qty_change, kind, ref_id, username
    ) VALUES (
      now(), p_sku, p_qty_change, 'adjustment', v_id, p_username
    );
  END IF;

  -- 7. Idempotency result.
  IF v_ok THEN
    INSERT INTO idempotency (
      username, action, request_id, result
    ) VALUES (
      p_username, 'stock_adjust', p_client_request_id,
      jsonb_build_object(
        'ok', true,
        'reason', NULL,
        'id', v_id,
        'qty_change', p_qty_change,
        'reason_out', trim(p_reason)
      )
    ) ON CONFLICT (username, action, request_id) DO NOTHING;
  END IF;

  -- 8. Return.
  out_ok := v_ok;
  out_reason := v_reason;
  out_id := v_id;
  out_qty_change := p_qty_change;
  out_reason_out := trim(p_reason);
  RETURN QUERY SELECT out_ok, out_reason, out_id, out_qty_change, out_reason_out;
END;
$$;

-- ---------------------------------------------------------------------------
-- sales_edit: edit a completed sale (admin only).
-- Returns old quantities to stock, then validates and applies new lines.
-- Existing lines keep their original unit_cost; new lines use current cost.
-- ---------------------------------------------------------------------------
CREATE FUNCTION sales_edit(
  p_username text,
  p_client_request_id uuid,
  p_receipt_no text,
  p_reason text,
  p_doc_number text DEFAULT NULL,
  p_doc_date timestamptz DEFAULT NULL,
  p_terms text DEFAULT NULL,
  p_due_date timestamptz DEFAULT NULL,
  p_tax_mode text DEFAULT NULL,
  p_discount_type text DEFAULT NULL,
  p_discount_value numeric(12,2) DEFAULT NULL,
  p_payment_method text DEFAULT NULL,
  p_lines jsonb DEFAULT NULL
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_receipt_no text,
  out_doc_number text,
  out_subtotal numeric(12,2),
  out_discount numeric(12,2),
  out_tax_amount numeric(12,2),
  out_total numeric(12,2),
  out_balance_due numeric(12,2),
  out_payment_status text,
  out_payment_method text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role text;
  v_sale record;
  v_existing jsonb;
  v_before jsonb;
  v_doc_number text;
  v_doc_date timestamptz;
  v_due_date timestamptz;
  v_subtotal numeric(12,2);
  v_discount numeric(12,2);
  v_tax_amount numeric(12,2);
  v_total numeric(12,2);
  v_balance_due numeric(12,2);
  v_payment_status text;
  v_payment_method text;
  v_line_count int := 0;
  v_sku text;
  v_qty int;
  v_unit_price numeric(12,2);
  v_catalog_price numeric(12,2);
  v_unit_cost numeric(12,2);
  v_product_active boolean;
  v_product_name text;
  v_line_rec record;
  v_line_total numeric(12,2);
  v_line_tax numeric(12,2);
  v_line_description text;
  v_line_tax_code text;
  v_on_hand int;
  v_old_unit_cost numeric(12,2);
  v_sku_was_on_doc boolean;
  v_lines_provided boolean := p_lines IS NOT NULL;
  v_ok boolean := true;
  v_reason text := NULL;

  -- Parallel arrays for merged line data
  v_line_skus text[];
  v_line_qtys int[];
  v_line_prices numeric(12,2)[];
  v_line_costs numeric(12,2)[];
  v_line_tax_codes text[];
  v_line_names text[];
  v_line_descriptions text[];
  v_line_totals numeric(12,2)[];
  v_line_taxes numeric(12,2)[];
BEGIN
  -- 1. Idempotency check.
  IF v_ok THEN
    SELECT result INTO v_existing
      FROM idempotency
     WHERE username = p_username
       AND action = 'sales_edit'
       AND request_id = p_client_request_id;

    IF v_existing IS NOT NULL THEN
      out_ok := (v_existing->>'ok')::boolean;
      out_reason := v_existing->>'reason';
      out_receipt_no := v_existing->>'receipt_no';
      out_doc_number := v_existing->>'doc_number';
      out_subtotal := (v_existing->>'subtotal')::numeric(12,2);
      out_discount := (v_existing->>'discount')::numeric(12,2);
      out_tax_amount := (v_existing->>'tax_amount')::numeric(12,2);
      out_total := (v_existing->>'total')::numeric(12,2);
      out_balance_due := (v_existing->>'balance_due')::numeric(12,2);
      out_payment_status := v_existing->>'payment_status';
      out_payment_method := v_existing->>'payment_method';
      RETURN QUERY SELECT out_ok, out_reason, out_receipt_no, out_doc_number,
        out_subtotal, out_discount, out_tax_amount, out_total,
        out_balance_due, out_payment_status, out_payment_method;
      RETURN;
    END IF;
  END IF;

  -- 2. Load and lock user (admin only).
  IF v_ok THEN
    SELECT * INTO v_user
      FROM users
     WHERE username = p_username
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'User not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF NOT v_user.active THEN
      v_ok := false;
      v_reason := 'User is deactivated.';
    END IF;
    v_role := v_user.role;
  END IF;

  IF v_ok THEN
    IF v_role <> 'admin' THEN
      v_ok := false;
      v_reason := 'Admin only.';
    END IF;
  END IF;

  -- 3. Validate reason length.
  IF v_ok THEN
    IF char_length(trim(p_reason)) < 3 OR char_length(trim(p_reason)) > 160 THEN
      v_ok := false;
      v_reason := 'Reason must be between 3 and 160 characters.';
    END IF;
  END IF;

  -- 4. Load and lock the sale.
  IF v_ok THEN
    SELECT * INTO v_sale
      FROM sales
     WHERE receipt_no = p_receipt_no
       FOR UPDATE;
    IF NOT FOUND THEN
      v_ok := false;
      v_reason := 'Receipt not found.';
    END IF;
  END IF;

  IF v_ok THEN
    IF v_sale.status = 'Voided' OR v_sale.payment_status = 'Voided' THEN
      v_ok := false;
      v_reason := 'Receipt is already voided.';
    END IF;
  END IF;

  -- 5. Before snapshot.
  IF v_ok THEN
    v_before := jsonb_build_object(
      'receipt_no', v_sale.receipt_no,
      'created_at', v_sale.created_at,
      'doc_date', v_sale.doc_date,
      'customer_id', v_sale.customer_id,
      'doc_type', v_sale.doc_type,
      'doc_number', v_sale.doc_number,
      'due_date', v_sale.due_date,
      'terms', v_sale.terms,
      'tax_mode', v_sale.tax_mode,
      'discount_type', v_sale.discount_type,
      'discount_value', v_sale.discount_value,
      'discount', v_sale.discount,
      'subtotal', v_sale.subtotal,
      'tax_amount', v_sale.tax_amount,
      'total', v_sale.total,
      'balance_due', v_sale.balance_due,
      'payment_status', v_sale.payment_status,
      'payment_method', v_sale.payment_method,
      'status', v_sale.status,
      'items', (
        SELECT jsonb_agg(jsonb_build_object(
          'line_no', i.line_no,
          'sku', i.sku,
          'name', i.name,
          'description', i.description,
          'qty', i.qty,
          'unit_price', i.unit_price,
          'line_total', i.line_total,
          'tax_code', i.tax_code,
          'tax_amount', i.tax_amount,
          'unit_cost', i.unit_cost
        ) ORDER BY i.line_no)
        FROM sale_items i
        WHERE i.receipt_no = v_sale.receipt_no
      )
    );
  END IF;

  -- 6. Initialize result values from existing sale.
  IF v_ok THEN
    v_subtotal := v_sale.subtotal;
    v_discount := v_sale.discount;
    v_tax_amount := v_sale.tax_amount;
    v_total := v_sale.total;
    v_balance_due := v_sale.balance_due;
    v_payment_status := v_sale.payment_status;
    v_payment_method := v_sale.payment_method;
  END IF;

  -- 7. Determine header fields.
  IF v_ok THEN
    v_doc_number := COALESCE(p_doc_number, v_sale.doc_number);
    v_doc_date := COALESCE(p_doc_date, v_sale.doc_date);

    IF p_terms IS NOT NULL THEN
      IF p_terms NOT IN ('Due on receipt', 'Net 7', 'Net 15', 'Net 30', 'Custom') THEN
        v_ok := false;
        v_reason := 'Invalid terms.';
      END IF;
    ELSE
      p_terms := v_sale.terms;
    END IF;

    IF p_due_date IS NOT NULL THEN
      v_due_date := p_due_date;
      IF v_due_date < v_doc_date THEN
        v_ok := false;
        v_reason := 'Due date must be on or after the document date.';
      END IF;
    ELSIF p_terms IS DISTINCT FROM v_sale.terms OR p_doc_date IS DISTINCT FROM v_sale.doc_date THEN
      CASE p_terms
        WHEN 'Due on receipt' THEN v_due_date := v_doc_date;
        WHEN 'Net 7' THEN v_due_date := v_doc_date + interval '7 days';
        WHEN 'Net 15' THEN v_due_date := v_doc_date + interval '15 days';
        WHEN 'Net 30' THEN v_due_date := v_doc_date + interval '30 days';
        WHEN 'Custom' THEN
          v_ok := false;
          v_reason := 'Due date is required for custom terms.';
        ELSE
          v_ok := false;
          v_reason := 'Invalid terms.';
      END CASE;
    ELSE
      v_due_date := v_sale.due_date;
    END IF;

    IF p_tax_mode IS NOT NULL THEN
      IF p_tax_mode NOT IN ('Non-VAT', 'VAT') THEN
        v_ok := false;
        v_reason := 'Invalid tax mode.';
      END IF;
    ELSE
      p_tax_mode := v_sale.tax_mode;
    END IF;

    IF p_discount_type IS NOT NULL THEN
      IF p_discount_type NOT IN ('amount', 'percent') THEN
        v_ok := false;
        v_reason := 'Invalid discount type.';
      END IF;
    ELSE
      p_discount_type := v_sale.discount_type;
    END IF;

    IF p_discount_value IS NOT NULL THEN
      IF p_discount_value < 0 THEN
        v_ok := false;
        v_reason := 'Discount cannot be negative.';
      END IF;
    ELSE
      p_discount_value := v_sale.discount_value;
    END IF;

    -- Payment method validation.
    IF p_payment_method IS NOT NULL THEN
      IF v_sale.doc_type = 'Sales Receipt' THEN
        IF p_payment_method NOT IN ('Cash', 'GCash', 'Maya', 'Bank transfer') THEN
          v_ok := false;
          v_reason := 'Invalid payment method.';
        END IF;
      ELSE
        v_ok := false;
        v_reason := 'Invoices must not have a payment method.';
      END IF;
      v_payment_method := p_payment_method;
    END IF;
  END IF;

  -- 8. Process lines if provided.
  IF v_ok AND v_lines_provided THEN
    IF jsonb_typeof(p_lines) <> 'array' THEN
      v_ok := false;
      v_reason := 'Lines must be an array.';
    ELSIF jsonb_array_length(p_lines) = 0 THEN
      v_ok := false;
      v_reason := 'At least one line is required.';
    ELSIF jsonb_array_length(p_lines) > 40 THEN
      v_ok := false;
      v_reason := 'Maximum 40 lines allowed.';
    END IF;
  END IF;

  IF v_ok AND v_lines_provided THEN
    -- Return old quantities to stock.
    FOR v_line_rec IN
      SELECT sku, qty FROM sale_items WHERE receipt_no = v_sale.receipt_no
    LOOP
      INSERT INTO stock_movements (
        created_at, sku, qty_change, kind, ref_id, username
      ) VALUES (
        now(), v_line_rec.sku, v_line_rec.qty, 'edit_return', v_sale.receipt_no, p_username
      );
    END LOOP;

    -- Delete old sale items.
    DELETE FROM sale_items WHERE receipt_no = v_sale.receipt_no;

    -- Process new lines.
    FOR v_line_rec IN
      SELECT
        (elem ->> 'sku') AS sku,
        SUM((elem ->> 'qty')::int) AS total_qty,
        MAX((elem ->> 'unit_price')::numeric) AS unit_price,
        COUNT(DISTINCT (elem ->> 'unit_price')) AS price_count,
        COUNT(DISTINCT (elem ->> 'tax_code')) AS tax_code_count,
        COALESCE(MAX(NULLIF(elem ->> 'tax_code', '')), 'VAT') AS tax_code,
        COALESCE(MAX(NULLIF(elem ->> 'description', '')), '') AS description
      FROM jsonb_array_elements(p_lines) AS elem
      GROUP BY (elem ->> 'sku')
      ORDER BY (elem ->> 'sku')
    LOOP
      IF v_line_rec.price_count > 1 OR v_line_rec.tax_code_count > 1 THEN
        v_ok := false;
        v_reason := 'Duplicate SKU ' || v_line_rec.sku || ' has conflicting price or tax code.';
        EXIT;
      END IF;

      v_sku := v_line_rec.sku;
      v_qty := v_line_rec.total_qty;

      IF v_qty < 1 OR v_qty > 10000 THEN
        v_ok := false;
        v_reason := 'Quantity per part must be between 1 and 10,000 after merging duplicate SKUs.';
        EXIT;
      END IF;

      SELECT p.active, p.selling_price, p.cost_price, p.on_hand, p.name
        INTO v_product_active, v_catalog_price, v_unit_cost, v_on_hand, v_product_name
        FROM products p
       WHERE p.sku = v_sku
         FOR UPDATE;

      IF NOT FOUND THEN
        v_ok := false;
        v_reason := 'Product not found: ' || v_sku;
        EXIT;
      END IF;

      v_sku_was_on_doc := EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_before->'items') AS item
        WHERE (item->>'sku') = v_sku
      );

      IF NOT v_sku_was_on_doc AND NOT v_product_active THEN
        v_ok := false;
        v_reason := 'Product is inactive: ' || v_sku;
        EXIT;
      END IF;

      IF v_line_rec.unit_price IS NOT NULL THEN
        v_unit_price := v_line_rec.unit_price;
        IF v_unit_price <= 0 OR v_unit_price > 1000000 THEN
          v_ok := false;
          v_reason := 'Unit price must be greater than 0 and at most 1,000,000.';
          EXIT;
        END IF;
      ELSE
        v_unit_price := v_catalog_price;
      END IF;

      IF v_sku_was_on_doc THEN
        SELECT (item->>'unit_cost')::numeric INTO v_old_unit_cost
          FROM jsonb_array_elements(v_before->'items') AS item
         WHERE (item->>'sku') = v_sku
         LIMIT 1;
        IF v_old_unit_cost IS NOT NULL THEN
          v_unit_cost := v_old_unit_cost;
        END IF;
      END IF;

      v_line_tax_code := v_line_rec.tax_code;
      v_line_total := round(v_qty * v_unit_price::numeric, 2);
      IF p_tax_mode = 'VAT' AND v_line_tax_code = 'VAT' THEN
        v_line_tax := round(v_line_total * 0.12, 2);
      ELSE
        v_line_tax := 0;
      END IF;

      IF v_on_hand < v_qty THEN
        v_ok := false;
        v_reason := 'Insufficient stock for ' || v_sku || ' (on hand: ' || v_on_hand || ').';
        EXIT;
      END IF;

      v_line_count := v_line_count + 1;
      v_line_skus[v_line_count] := v_sku;
      v_line_qtys[v_line_count] := v_qty;
      v_line_prices[v_line_count] := v_unit_price;
      v_line_costs[v_line_count] := v_unit_cost;
      v_line_tax_codes[v_line_count] := v_line_tax_code;
      v_line_names[v_line_count] := v_product_name;
      v_line_descriptions[v_line_count] := v_line_rec.description;
      v_line_totals[v_line_count] := v_line_total;
      v_line_taxes[v_line_count] := v_line_tax;

      v_subtotal := v_subtotal + v_line_total;
      v_tax_amount := v_tax_amount + v_line_tax;
    END LOOP;

    IF v_ok THEN
      IF v_line_count < 1 OR v_line_count > 40 THEN
        v_ok := false;
        v_reason := 'Line count must be between 1 and 40 after merging duplicate SKUs.';
      END IF;
    END IF;

    IF v_ok THEN
      -- Recalculate from accumulated arrays.
      v_subtotal := 0;
      v_tax_amount := 0;
      FOR i IN 1..v_line_count LOOP
        v_subtotal := v_subtotal + v_line_totals[i];
        v_tax_amount := v_tax_amount + v_line_taxes[i];
      END LOOP;

      IF p_discount_type = 'amount' THEN
        v_discount := p_discount_value;
      ELSE
        v_discount := round(v_subtotal * p_discount_value / 100, 2);
      END IF;

      IF v_discount < 0 THEN
        v_ok := false;
        v_reason := 'Discount cannot be negative.';
      END IF;

      IF v_ok THEN
        IF v_discount > v_subtotal THEN
          v_ok := false;
          v_reason := 'Discount cannot exceed subtotal.';
        END IF;
      END IF;

      v_total := round(v_subtotal - v_discount + v_tax_amount, 2);

      IF v_sale.doc_type = 'Sales Receipt' THEN
        v_payment_status := 'Paid';
        v_balance_due := 0;
      ELSE
        v_payment_status := CASE WHEN v_total = 0 THEN 'Paid' ELSE 'Unpaid' END;
        v_balance_due := v_total;
      END IF;

      -- Update sale header.
      UPDATE sales
         SET doc_number = v_doc_number,
             doc_date = v_doc_date,
             due_date = v_due_date,
             terms = p_terms,
             tax_mode = p_tax_mode,
             discount_type = p_discount_type,
             discount_value = p_discount_value,
             discount = v_discount,
             subtotal = v_subtotal,
             tax_amount = v_tax_amount,
             total = v_total,
             balance_due = v_balance_due,
             payment_status = v_payment_status,
             payment_method = v_payment_method
       WHERE receipt_no = v_sale.receipt_no;

      -- Insert new sale items and stock movements.
      FOR i IN 1..v_line_count LOOP
        INSERT INTO sale_items (
          receipt_no, line_no, sku, name, description, qty, unit_price,
          line_total, tax_code, tax_amount, unit_cost
        ) VALUES (
          v_sale.receipt_no, i, v_line_skus[i], v_line_names[i],
          COALESCE(NULLIF(v_line_descriptions[i], ''), v_line_names[i]),
          v_line_qtys[i], v_line_prices[i],
          v_line_totals[i], v_line_tax_codes[i], v_line_taxes[i],
          v_line_costs[i]
        );

        INSERT INTO stock_movements (
          created_at, sku, qty_change, kind, ref_id, username
        ) VALUES (
          now(), v_line_skus[i], -v_line_qtys[i], 'edit_sale', v_sale.receipt_no, p_username
        );
      END LOOP;

      -- Receipt history snapshot.
      INSERT INTO receipt_history (
        receipt_no, action, edited_at, edited_by, reason, before
      ) VALUES (
        v_sale.receipt_no, 'edit', now(), p_username, p_reason, v_before
      );
    END IF;
  END IF;

  -- 9. Header-only edit (when lines not provided).
  IF v_ok AND NOT v_lines_provided THEN
    UPDATE sales
       SET doc_number = v_doc_number,
           doc_date = v_doc_date,
           due_date = v_due_date,
           terms = p_terms,
           tax_mode = p_tax_mode,
           discount_type = p_discount_type,
           discount_value = p_discount_value,
           discount = v_discount,
           subtotal = v_subtotal,
           tax_amount = v_tax_amount,
           total = v_total,
           balance_due = v_balance_due,
           payment_status = v_payment_status,
           payment_method = v_payment_method
     WHERE receipt_no = v_sale.receipt_no;
  END IF;

  -- 10. Idempotency result.
  IF v_ok THEN
    INSERT INTO idempotency (
      username, action, request_id, result
    ) VALUES (
      p_username, 'sales_edit', p_client_request_id,
      jsonb_build_object(
        'ok', true,
        'reason', NULL,
        'receipt_no', v_sale.receipt_no,
        'doc_number', v_doc_number,
        'subtotal', v_subtotal,
        'discount', v_discount,
        'tax_amount', v_tax_amount,
        'total', v_total,
        'balance_due', v_balance_due,
        'payment_status', v_payment_status,
        'payment_method', v_payment_method
      )
    ) ON CONFLICT (username, action, request_id) DO NOTHING;
  END IF;

  -- 11. Return.
  out_ok := v_ok;
  out_reason := v_reason;
  out_receipt_no := v_sale.receipt_no;
  out_doc_number := v_doc_number;
  out_subtotal := v_subtotal;
  out_discount := v_discount;
  out_tax_amount := v_tax_amount;
  out_total := v_total;
  out_balance_due := v_balance_due;
  out_payment_status := v_payment_status;
  out_payment_method := v_payment_method;
  RETURN QUERY SELECT out_ok, out_reason, out_receipt_no, out_doc_number,
    out_subtotal, out_discount, out_tax_amount, out_total,
    out_balance_due, out_payment_status, out_payment_method;
END;
$$;
