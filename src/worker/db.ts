import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { Env } from "./env.ts";

export type Db = NeonQueryFunction<false, false>;

export function getDb(env: Env): Db {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }
  return neon(env.DATABASE_URL);
}

export async function query<T>(
  sql: Db,
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await sql.query(text, params)) as unknown as T[];
}
