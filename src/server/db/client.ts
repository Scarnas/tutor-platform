import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/config/env";
import * as schema from "./schema";

type Client = ReturnType<typeof postgres>;

const globalForDb = globalThis as typeof globalThis & { tutorbaseSql?: Client };

/** One pool per process; reused across hot reloads in development. */
const sql = globalForDb.tutorbaseSql ?? postgres(env.DATABASE_URL, { max: 10, onnotice: () => {} });
if (env.NODE_ENV !== "production") globalForDb.tutorbaseSql = sql;

export const db = drizzle(sql, { schema });

export type Database = typeof db;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Accepted by queries that must work both inside and outside a transaction. */
export type Executor = Database | Transaction;

export async function closeDatabase(): Promise<void> {
  await sql.end({ timeout: 5 });
}
