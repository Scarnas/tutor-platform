import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { syncSubjects } from "../src/server/db/reference-data";
import * as schema from "../src/server/db/schema";

/** Applies pending SQL migrations from ./drizzle, then syncs reference data. */
export async function runMigrations(databaseUrl: string): Promise<void> {
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  try {
    const db = drizzle(sql, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
    await syncSubjects(db);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv.includes("--test") ? "TEST_DATABASE_URL" : "DATABASE_URL";
  const url = process.env[target];
  if (!url) throw new Error(`${target} is not set`);
  await runMigrations(url);
  process.stdout.write(`Migrations applied (${target}).\n`);
}
