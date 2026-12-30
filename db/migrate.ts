import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { assertDevBranch, getDb } from "./client.ts";
import { splitSqlStatements } from "./sql.ts";

async function main() {
  const sql = getDb();
  await assertDevBranch(sql);
  const migrationsDir = resolve(process.cwd(), "db/migrations");
  const files = readdirSync(migrationsDir)
    .filter((name) => /^\d+.*\.sql$/.test(name))
    .sort();

  await sql.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );

  const appliedRows = (await sql.query(
    "SELECT version FROM schema_migrations",
  )) as Array<{ version: string }>;
  const applied = new Set(appliedRows.map((row) => row.version));

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    if (applied.has(version)) {
      console.log(`Already applied: ${file}`);
      continue;
    }

    const text = readFileSync(join(migrationsDir, file), "utf8");
    const statements = splitSqlStatements(text);
    if (!statements.length) {
      console.log(`Skipped empty migration: ${file}`);
      continue;
    }

    await sql.transaction((txn) => [
      ...statements.map((statement) => txn.query(statement)),
      txn.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]),
    ]);
    console.log(`Applied: ${file}`);
  }

  console.log(`Migrations up to date (${files.length} files).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
