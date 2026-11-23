import { runMigrations } from "../../scripts/migrate";

/** Brings the test database up to date once before the integration suite runs. */
export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL must be set to run integration tests");
  if (url === process.env.DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must not point at the development database");
  }
  await runMigrations(url);
}
