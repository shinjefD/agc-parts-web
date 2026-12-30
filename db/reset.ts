import { assertDevBranch, getDb } from "./client.ts";

/**
 * Dev-only clean schema reset. The branch guard stops this from touching
 * production/main even when pointed at the wrong connection string.
 */
async function main() {
  if (!process.argv.includes("--yes")) {
    throw new Error("Refusing to reset without --yes.");
  }
  const sql = getDb();
  const branchId = await assertDevBranch(sql);

  await sql.transaction((txn) => [
    txn.query("DROP SCHEMA public CASCADE"),
    txn.query("CREATE SCHEMA public"),
  ]);

  console.log(`Reset public schema on Neon dev branch ${branchId}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
