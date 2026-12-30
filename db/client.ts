import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { requireEnv } from "./env.ts";

export type Db = NeonQueryFunction<false, false>;

export function getDb(): Db {
  return neon(requireEnv("DATABASE_URL"));
}

/**
 * Refuse destructive/dev database work unless connected to the branch named
 * by NEON_DEV_BRANCH_ID in the local environment/.dev.vars.
 */
export async function assertDevBranch(sql: Db): Promise<string> {
  const expected = requireEnv("NEON_DEV_BRANCH_ID");
  const rows = (await sql.query(
    "SELECT current_setting('neon.branch_id', true) AS branch_id",
  )) as Array<{ branch_id: string | null }>;
  const actual = rows[0]?.branch_id;
  if (!actual) {
    throw new Error(
      "Could not determine the Neon branch id. This script only runs against a Neon dev branch.",
    );
  }
  if (actual !== expected) {
    throw new Error(
      `Refusing to run: connected branch ${actual} does not match NEON_DEV_BRANCH_ID.`,
    );
  }
  return actual;
}
