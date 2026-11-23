import "dotenv/config";
import { z } from "zod";
import { policy } from "../src/config/policy";
import { issueAuthToken } from "../src/server/auth/tokens";
import { closeDatabase, db } from "../src/server/db/client";
import { users } from "../src/server/db/schema";
import { absoluteUrl } from "../src/server/urls";

/**
 * Creates an admin account without ever handling a password: it prints a one-time link on
 * which the admin sets their own.
 *
 *   npm run admin:create -- "Vardas Pavardė" vardas@imone.lt
 */
const [fullName, email] = process.argv.slice(2);
const input = z
  .object({ fullName: z.string().trim().min(2), email: z.email().toLowerCase() })
  .safeParse({ fullName, email });

try {
  if (!input.success) {
    throw new Error('Usage: npm run admin:create -- "Full Name" email@example.com');
  }
  const url = await db.transaction(async (tx) => {
    const [admin] = await tx
      .insert(users)
      .values({ ...input.data, role: "admin" })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    if (!admin) throw new Error(`An account with ${input.data.email} already exists.`);
    const token = await issueAuthToken(tx, {
      userId: admin.id,
      kind: "password_reset",
      ttlMinutes: policy.auth.passwordResetMinutes,
    });
    return absoluteUrl({ pathname: "/reset-password", query: { token } });
  });
  process.stdout.write(
    `Admin created. Set the password within ${policy.auth.passwordResetMinutes} minutes at:\n${url}\n`,
  );
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
