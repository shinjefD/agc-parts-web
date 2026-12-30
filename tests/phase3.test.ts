import { createHash } from "node:crypto";
import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertDevBranch, getDb, type Db } from "../db/client.ts";
import { requireEnv } from "../db/env.ts";
import { app } from "../src/worker/app.ts";
import {
  requireAdmin,
  requireUser,
  SESSION_SECONDS,
  type AppEnv,
} from "../src/worker/auth.ts";

const ORIGIN = "http://localhost";
const TEST_USERS = ["test.lockout", "test.inactive"];

let sql: Db;
let env: { DATABASE_URL: string };
let adminPin: string;
let encoderPin: string;

interface CallOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  cookie?: string;
  origin?: string | null;
  headers?: Record<string, string>;
}

async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await sql.query(text, params)) as unknown as T[];
}

async function count(text: string, params: unknown[] = []): Promise<number> {
  const rows = await query<Record<string, number>>(text, params);
  return Number(Object.values(rows[0] ?? { value: 0 })[0]);
}

async function call(path: string, options: CallOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.origin !== null) {
    headers.set("Origin", options.origin ?? ORIGIN);
  }
  if (options.body !== undefined || options.rawBody !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }

  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
  };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  } else if (options.rawBody !== undefined) {
    init.body = options.rawBody;
  }

  return app.request(`${ORIGIN}${path}`, init, env);
}

async function login(username: string, pin: string): Promise<Response> {
  return call("/api/auth/login", {
    method: "POST",
    body: { username, pin },
  });
}

function tokenFrom(response: Response): string {
  const header = response.headers.get("set-cookie") ?? "";
  const match = /agc_session=([^;]+)/.exec(header);
  if (!match?.[1]) {
    throw new Error(`No session cookie in response: ${header}`);
  }
  return match[1];
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

beforeAll(async () => {
  sql = getDb();
  await assertDevBranch(sql);
  env = { DATABASE_URL: requireEnv("DATABASE_URL") };
  adminPin = requireEnv("SEED_ADMIN_PIN");
  encoderPin = requireEnv("SEED_ENCODER_PIN");

  await query("DELETE FROM sessions");
  await query(
    "DELETE FROM users WHERE username = ANY($1::text[])",
    [TEST_USERS],
  );
  await query(
    `INSERT INTO users (username, display_name, role, pin_hash, active)
     VALUES
       ('test.lockout', 'Lock Test', 'encoder', crypt($1, gen_salt('bf', 10)), true),
       ('test.inactive', 'Inactive Test', 'encoder', crypt($1, gen_salt('bf', 10)), true)`,
    [encoderPin],
  );
});

beforeEach(async () => {
  await query("DELETE FROM sessions");
  await query(
    `UPDATE users
        SET active = true,
            failed_attempts = 0,
            locked_until = NULL
      WHERE username = ANY($1::text[])`,
    [[...TEST_USERS, "owner", "encoder"]],
  );
});

afterAll(async () => {
  await query("DELETE FROM sessions");
  await query(
    "DELETE FROM users WHERE username = ANY($1::text[])",
    [TEST_USERS],
  );
  await query(
    `UPDATE users
        SET active = true,
            failed_attempts = 0,
            locked_until = NULL
      WHERE username IN ('owner', 'encoder')`,
  );
});

describe("Phase 3 auth", () => {
  it("enforces Origin on writes, rejects malformed input, and returns JSON 404s", async () => {
    const noOrigin = await call("/api/auth/login", {
      method: "POST",
      body: { username: "owner", pin: adminPin },
      origin: null,
    });
    expect(noOrigin.status).toBe(403);
    expect(await noOrigin.json()).toEqual({ error: "Invalid request origin." });

    const evilOrigin = await call("/api/auth/login", {
      method: "POST",
      body: { username: "owner", pin: adminPin },
      origin: "https://evil.example",
    });
    expect(evilOrigin.status).toBe(403);

    const malformed = [
      {},
      { username: "owner", pin: "123" },
      { username: "owner", pin: "12ab" },
      { username: "bad name!", pin: adminPin },
      { username: "", pin: adminPin },
    ];
    for (const body of malformed) {
      const response = await call("/api/auth/login", {
        method: "POST",
        body,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Enter your username and a 4 to 8 digit PIN.",
      });
    }

    const badJson = await call("/api/auth/login", {
      method: "POST",
      rawBody: "{not-json",
    });
    expect(badJson.status).toBe(400);

    const badUser = await login("no.such.user", encoderPin);
    expect(badUser.status).toBe(401);
    expect(await badUser.json()).toEqual({
      error: "Username or PIN is incorrect.",
    });

    const unknown = await call("/api/does-not-exist");
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get("content-type")).toContain("application/json");
    expect(await unknown.json()).toEqual({ error: "Not found" });

    const health = await call("/api/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });
  });

  it("sets a six-hour HttpOnly Secure Strict cookie, stores only the hash, and revokes on logout", async () => {
    const response = await login(" OWNER ", adminPin);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({
      username: "owner",
      displayName: "Owner",
      role: "admin",
    });

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("agc_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain(`Max-Age=${SESSION_SECONDS}`);

    const token = tokenFrom(response);
    const sessions = await query<{
      token_hash: string;
      expires_in_seconds: number;
    }>(
      `SELECT token_hash,
              EXTRACT(EPOCH FROM (expires_at - now()))::int AS expires_in_seconds
         FROM sessions
        WHERE username = 'owner'`,
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0].token_hash).not.toBe(token);
    expect(sessions[0].token_hash).toBe(hashToken(token));
    expect(sessions[0].expires_in_seconds).toBeGreaterThan(SESSION_SECONDS - 120);
    expect(sessions[0].expires_in_seconds).toBeLessThanOrEqual(SESSION_SECONDS + 5);

    const me = await call("/api/auth/me", {
      cookie: `agc_session=${token}`,
    });
    expect(me.status).toBe(200);
    expect(me.headers.get("cache-control")).toContain("no-store");
    expect(await me.json()).toEqual({
      username: "owner",
      displayName: "Owner",
      role: "admin",
    });

    const evilLogout = await call("/api/auth/logout", {
      method: "POST",
      cookie: `agc_session=${token}`,
      origin: "https://evil.example",
    });
    expect(evilLogout.status).toBe(403);
    expect(
      await count("SELECT count(*)::int FROM sessions WHERE username = 'owner'"),
    ).toBe(1);

    const logout = await call("/api/auth/logout", {
      method: "POST",
      cookie: `agc_session=${token}`,
    });
    expect(logout.status).toBe(200);
    expect(await logout.json()).toEqual({ ok: true });
    const cleared = logout.headers.get("set-cookie") ?? "";
    expect(cleared).toContain("agc_session=;");
    expect(cleared).toContain("Max-Age=0");
    expect(
      await count("SELECT count(*)::int FROM sessions WHERE username = 'owner'"),
    ).toBe(0);

    const afterLogout = await call("/api/auth/me", {
      cookie: `agc_session=${token}`,
    });
    expect(afterLogout.status).toBe(401);
    expect(await afterLogout.json()).toEqual({
      error: "Your session expired. Sign in again.",
    });
    expect(afterLogout.headers.get("set-cookie") ?? "").toContain(
      "agc_session=;",
    );
  });

  it("allows encoder sessions on user routes but blocks admin-only middleware with 403", async () => {
    const response = await login("encoder", encoderPin);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      username: "encoder",
      displayName: "Encoder",
      role: "encoder",
    });
    const token = tokenFrom(response);

    const protectedApp = new Hono<AppEnv>();
    protectedApp.get("/admin-only", requireUser, requireAdmin, (c) =>
      c.json({ ok: true }),
    );

    const denied = await protectedApp.request(
      `${ORIGIN}/admin-only`,
      { headers: { Cookie: `agc_session=${token}` } },
      env,
    );
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({
      error: "You do not have access to that.",
    });

    const noSession = await protectedApp.request(
      `${ORIGIN}/admin-only`,
      {},
      env,
    );
    expect(noSession.status).toBe(401);

    const adminResponse = await login("owner", adminPin);
    expect(adminResponse.status).toBe(200);
    const adminToken = tokenFrom(adminResponse);
    const allowed = await protectedApp.request(
      `${ORIGIN}/admin-only`,
      { headers: { Cookie: `agc_session=${adminToken}` } },
      env,
    );
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ ok: true });
  });

  it("resets failures after a correct PIN and locks for 10 minutes after five failures", async () => {
    const wrongPin = encoderPin === "000000" ? "111111" : "000000";

    for (let attempt = 1; attempt <= 4; attempt++) {
      const response = await login("test.lockout", wrongPin);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: "Username or PIN is incorrect.",
      });
      const state = await query<{
        failed_attempts: number;
        locked_until: string | null;
      }>(
        `SELECT failed_attempts, locked_until
           FROM users
          WHERE username = 'test.lockout'`,
      );
      expect(state[0]).toEqual({
        failed_attempts: attempt,
        locked_until: null,
      });
    }

    const success = await login("test.lockout", encoderPin);
    expect(success.status).toBe(200);
    const stateAfterSuccess = await query<{
      failed_attempts: number;
      locked_until: string | null;
    }>(
      `SELECT failed_attempts, locked_until
         FROM users
        WHERE username = 'test.lockout'`,
    );
    expect(stateAfterSuccess[0]).toEqual({
      failed_attempts: 0,
      locked_until: null,
    });

    await query("DELETE FROM sessions");

    for (let attempt = 1; attempt <= 5; attempt++) {
      const response = await login("test.lockout", wrongPin);
      expect(response.status).toBe(401);
      const rows = await query<{
        failed_attempts: number;
        locked_until: string | null;
        lock_in_window: boolean;
      }>(
        `SELECT failed_attempts,
                locked_until,
                COALESCE(
                  locked_until BETWEEN now() + interval '9 minutes'
                                   AND now() + interval '11 minutes',
                  false
                ) AS lock_in_window
           FROM users
          WHERE username = 'test.lockout'`,
      );
      if (attempt < 5) {
        expect(rows[0]).toMatchObject({
          failed_attempts: attempt,
          locked_until: null,
        });
      } else {
        expect(rows[0].failed_attempts).toBe(0);
        expect(rows[0].locked_until).not.toBeNull();
        expect(rows[0].lock_in_window).toBe(true);
      }
    }

    const locked = await login("test.lockout", encoderPin);
    expect(locked.status).toBe(429);
    expect(await locked.json()).toEqual({
      error: "Too many tries. Wait about 10 minutes, then try again.",
    });
    expect(locked.headers.get("set-cookie")).toBeNull();
    expect(
      await count(
        "SELECT count(*)::int FROM sessions WHERE username = 'test.lockout'",
      ),
    ).toBe(0);

    await query(
      `UPDATE users
          SET locked_until = now() - interval '1 minute'
        WHERE username = 'test.lockout'`,
    );
    const afterExpiry = await login("test.lockout", encoderPin);
    expect(afterExpiry.status).toBe(200);
    expect(
      await query(
        `SELECT failed_attempts, locked_until
           FROM users
          WHERE username = 'test.lockout'`,
      ),
    ).toEqual([{ failed_attempts: 0, locked_until: null }]);
  });

  it("rejects expired sessions and clears the cookie", async () => {
    const response = await login("encoder", encoderPin);
    expect(response.status).toBe(200);
    const token = tokenFrom(response);

    await query(
      "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE token_hash = $1",
      [hashToken(token)],
    );

    const me = await call("/api/auth/me", {
      cookie: `agc_session=${token}`,
    });
    expect(me.status).toBe(401);
    expect(await me.json()).toEqual({
      error: "Your session expired. Sign in again.",
    });
    const cleared = me.headers.get("set-cookie") ?? "";
    expect(cleared).toContain("agc_session=;");
    expect(cleared).toContain("Max-Age=0");
  });

  it("rejects sessions and logins for a deactivated user", async () => {
    const response = await login("test.inactive", encoderPin);
    expect(response.status).toBe(200);
    const token = tokenFrom(response);

    await query(
      "UPDATE users SET active = false WHERE username = 'test.inactive'",
    );
    const me = await call("/api/auth/me", {
      cookie: `agc_session=${token}`,
    });
    expect(me.status).toBe(401);
    expect(await me.json()).toEqual({
      error: "Your session expired. Sign in again.",
    });

    const loginAgain = await login("test.inactive", encoderPin);
    expect(loginAgain.status).toBe(401);
    expect(await loginAgain.json()).toEqual({
      error: "Username or PIN is incorrect.",
    });
    expect(
      await count(
        "SELECT count(*)::int FROM sessions WHERE username = 'test.inactive'",
      ),
    ).toBe(1);

    await query(
      `UPDATE users
          SET active = true,
              failed_attempts = 0
        WHERE username = 'test.inactive'`,
    );
    const afterReactivate = await call("/api/auth/me", {
      cookie: `agc_session=${token}`,
    });
    expect(afterReactivate.status).toBe(200);
  });
});
