-- Atomic write operation for customers.
SET search_path = public, pg_temp;

CREATE FUNCTION customer_create(
  p_username text,
  p_client_request_id uuid,
  p_name text,
  p_type text,
  p_mobile text DEFAULT 'N/A',
  p_address text DEFAULT 'Not provided'
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_id text,
  out_name text,
  out_type text,
  out_mobile text,
  out_address text
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_existing jsonb;
  v_id text;
  v_ok boolean := true;
  v_reason text := NULL;
BEGIN
  -- 1. Idempotency check.
  SELECT result INTO v_existing
    FROM idempotency
   WHERE username = p_username
     AND action = 'customer_create'
     AND request_id = p_client_request_id;

  IF v_existing IS NOT NULL THEN
    RETURN QUERY SELECT
      (v_existing->>'ok')::boolean,
      v_existing->>'reason',
      v_existing->>'id',
      v_existing->>'name',
      v_existing->>'type',
      v_existing->>'mobile',
      v_existing->>'address';
    RETURN;
  END IF;

  -- 2. Load and lock user.
  SELECT * INTO v_user
    FROM users
   WHERE username = p_username
     FOR UPDATE;
  IF NOT FOUND THEN
    v_ok := false;
    v_reason := 'User not found.';
  ELSIF NOT v_user.active THEN
    v_ok := false;
    v_reason := 'User is deactivated.';
  END IF;

  -- 3. Validate inputs.
  IF v_ok THEN
    IF char_length(btrim(p_name)) < 2 OR char_length(btrim(p_name)) > 100 THEN
      v_ok := false;
      v_reason := 'Name must be between 2 and 100 characters.';
    ELSIF p_type NOT IN ('walk-in', 'mechanic', 'reseller') THEN
      v_ok := false;
      v_reason := 'Invalid customer type.';
    ELSIF p_mobile <> 'N/A' AND p_mobile !~ '^[0-9 +()\-]{7,30}$' THEN
      v_ok := false;
      v_reason := 'Invalid mobile number format.';
    ELSIF char_length(btrim(p_address)) > 200 THEN
      v_ok := false;
      v_reason := 'Address maximum 200 characters.';
    END IF;
  END IF;

  -- 4. Generate ID and insert.
  IF v_ok THEN
    v_id := 'CUST-' || LPAD(nextval('customer_seq')::text, 4, '0');
    
    INSERT INTO customers (id, name, type, mobile, address, created_at)
    VALUES (v_id, btrim(p_name), p_type, p_mobile, btrim(p_address), now());
  END IF;

  -- 5. Record idempotency.
  INSERT INTO idempotency (username, action, request_id, result)
  VALUES (
    p_username, 'customer_create', p_client_request_id,
    jsonb_build_object(
      'ok', v_ok,
      'reason', v_reason,
      'id', v_id,
      'name', btrim(p_name),
      'type', p_type,
      'mobile', p_mobile,
      'address', btrim(p_address)
    )
  );

  RETURN QUERY SELECT v_ok, v_reason, v_id, btrim(p_name), p_type, p_mobile, btrim(p_address);
END;
$$;
