-- Atomic login + lockout handling.
-- Five failed PIN attempts lock the account for 10 minutes.
CREATE FUNCTION auth_login(
  p_username text,
  p_pin text,
  p_session_hash text
)
RETURNS TABLE (
  out_ok boolean,
  out_reason text,
  out_username text,
  out_display_name text,
  out_role text
)
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_now timestamptz := now();
  v_next_attempts integer;
BEGIN
  SELECT *
    INTO v_user
    FROM users u
   WHERE u.username = p_username
     FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY
      SELECT false, 'invalid'::text, NULL::text, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF v_user.locked_until IS NOT NULL AND v_user.locked_until > v_now THEN
    RETURN QUERY
      SELECT false, 'locked'::text, NULL::text, NULL::text, NULL::text;
    RETURN;
  END IF;

  -- A lock that has already expired starts a fresh attempt window.
  IF v_user.locked_until IS NOT NULL THEN
    UPDATE users u
       SET failed_attempts = 0,
           locked_until = NULL
     WHERE u.username = v_user.username;
    v_user.failed_attempts := 0;
    v_user.locked_until := NULL;
  END IF;

  IF NOT v_user.active
     OR v_user.role NOT IN ('admin', 'encoder')
     OR crypt(p_pin, v_user.pin_hash) IS DISTINCT FROM v_user.pin_hash
  THEN
    v_next_attempts := v_user.failed_attempts + 1;
    IF v_next_attempts >= 5 THEN
      UPDATE users u
         SET failed_attempts = 0,
             locked_until = v_now + interval '10 minutes'
       WHERE u.username = v_user.username;
    ELSE
      UPDATE users u
         SET failed_attempts = v_next_attempts
       WHERE u.username = v_user.username;
    END IF;

    RETURN QUERY
      SELECT false, 'invalid'::text, NULL::text, NULL::text, NULL::text;
    RETURN;
  END IF;

  UPDATE users u
     SET failed_attempts = 0,
         locked_until = NULL
   WHERE u.username = v_user.username;

  INSERT INTO sessions (token_hash, username, expires_at)
  VALUES (p_session_hash, v_user.username, v_now + interval '6 hours');

  RETURN QUERY
    SELECT true,
           NULL::text,
           v_user.username,
           v_user.display_name,
           v_user.role;
END;
$$;
