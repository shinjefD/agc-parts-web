import type { Context, Handler, Hono, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { loginInputSchema, USERNAME_PATTERN } from "../shared/auth.ts";
import { getDb, query, type Db } from "./db.ts";
import type { Env } from "./env.ts";

export const SESSION_COOKIE = "agc_session";
export const SESSION_SECONDS = 6 * 60 * 60;

const SESSION_TOKEN_BYTES = 32;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type Role = "admin" | "encoder";

export interface AuthUser {
  username: string;
  displayName: string;
  role: Role;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: AuthUser;
  };
};

interface SessionUserRow {
  username: string;
  display_name: string;
  role: Role;
}

interface LoginRow {
  out_ok: boolean;
  out_reason: string | null;
  out_username: string | null;
  out_display_name: string | null;
  out_role: Role | null;
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "Strict" as const,
    path: "/",
    maxAge: SESSION_SECONDS,
  };
}

function setSessionCookie(c: Context<AppEnv>, token: string): void {
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions());
}

function clearSessionCookie(c: Context<AppEnv>): void {
  setCookie(c, SESSION_COOKIE, "", {
    ...sessionCookieOptions(),
    maxAge: 0,
  });
}

function generateSessionToken(): string {
  const bytes = new Uint8Array(SESSION_TOKEN_BYTES);
  crypto.getRandomValues(bytes);

  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function validTokenShape(token: string | undefined): token is string {
  return Boolean(token && token.length >= 30 && token.length <= 128);
}

async function findUserByTokenHash(
  sql: Db,
  tokenHash: string,
): Promise<AuthUser | null> {
  const rows = await query<SessionUserRow>(
    sql,
    `SELECT u.username, u.display_name, u.role
       FROM sessions s
       JOIN users u ON u.username = s.username
      WHERE s.token_hash = $1
        AND s.expires_at > now()
        AND u.active = true
        AND u.role IN ('admin', 'encoder')`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
}

export const checkWriteOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!MUTATING_METHODS.has(c.req.method)) {
    await next();
    return;
  }

  const origin = c.req.header("Origin");
  const requestOrigin = new URL(c.req.url).origin;
  if (!origin || origin !== requestOrigin) {
    return c.json({ error: "Invalid request origin." }, 403);
  }

  await next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!validTokenShape(token)) {
    return c.json({ error: "Sign in again." }, 401);
  }

  const tokenHash = await hashSessionToken(token);
  const user = await findUserByTokenHash(getDb(c.env), tokenHash);
  if (!user) {
    clearSessionCookie(c);
    return c.json({ error: "Your session expired. Sign in again." }, 401);
  }

  c.set("user", user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Sign in again." }, 401);
  }
  if (user.role !== "admin") {
    return c.json({ error: "You do not have access to that." }, 403);
  }
  await next();
};

export const loginHandler: Handler<AppEnv> = async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Enter your username and a 4 to 8 digit PIN." }, 400);
  }

  const parsed = loginInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Enter your username and a 4 to 8 digit PIN." }, 400);
  }

  const username = parsed.data.username.toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    return c.json({ error: "Enter your username and a 4 to 8 digit PIN." }, 400);
  }

  const token = generateSessionToken();
  const tokenHash = await hashSessionToken(token);
  const rows = await query<LoginRow>(
    getDb(c.env),
    `SELECT out_ok, out_reason, out_username, out_display_name, out_role
       FROM auth_login($1, $2, $3)`,
    [username, parsed.data.pin, tokenHash],
  );
  const result = rows[0];

  if (!result?.out_ok) {
    if (result?.out_reason === "locked") {
      return c.json(
        { error: "Too many tries. Wait about 10 minutes, then try again." },
        429,
      );
    }
    return c.json({ error: "Username or PIN is incorrect." }, 401);
  }

  if (!result.out_username || !result.out_display_name || !result.out_role) {
    throw new Error("Login returned incomplete user data.");
  }

  setSessionCookie(c, token);
  return c.json({
    username: result.out_username,
    displayName: result.out_display_name,
    role: result.out_role,
  });
};

export const logoutHandler: Handler<AppEnv> = async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  clearSessionCookie(c);

  if (!validTokenShape(token)) {
    return c.json({ error: "Sign in again." }, 401);
  }

  const tokenHash = await hashSessionToken(token);
  const rows = await query<{ token_hash: string }>(
    getDb(c.env),
    `DELETE FROM sessions
      WHERE token_hash = $1
        AND expires_at > now()
      RETURNING token_hash`,
    [tokenHash],
  );
  if (!rows.length) {
    return c.json({ error: "Your session expired. Sign in again." }, 401);
  }

  return c.json({ ok: true });
};

export const meHandler: Handler<AppEnv> = (c) => c.json(c.get("user"));

export function registerAuthRoutes(app: Hono<AppEnv>): void {
  app.post("/api/auth/login", loginHandler);
  app.post("/api/auth/logout", logoutHandler);
  app.get("/api/auth/me", requireUser, meHandler);
}
