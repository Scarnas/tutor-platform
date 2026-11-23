import { eq, sum } from "drizzle-orm";
import type { Executor, Transaction } from "@/server/db/client";
import { guardians, packageCredits } from "@/server/db/schema";

type CreditReason = (typeof packageCredits.reason.enumValues)[number];

/**
 * Serialises balance changes for one guardian. Take this lock before reading a balance that a
 * following write depends on, so two concurrent bookings cannot both spend the same credit.
 */
export async function lockGuardian(tx: Transaction, guardianId: string): Promise<void> {
  await tx
    .select({ id: guardians.id })
    .from(guardians)
    .where(eq(guardians.id, guardianId))
    .for("update");
}

/** The balance is never stored: it is the sum of the ledger. */
export async function getBalanceCents(executor: Executor, guardianId: string): Promise<number> {
  const [row] = await executor
    .select({ total: sum(packageCredits.deltaCents) })
    .from(packageCredits)
    .where(eq(packageCredits.guardianId, guardianId));
  return Number(row?.total ?? 0);
}

export async function addLedgerEntry(
  tx: Transaction,
  entry: {
    guardianId: string;
    deltaCents: number;
    reason: CreditReason;
    lessonId?: string;
    packageId?: string;
    note?: string;
    createdByUserId?: string;
  },
): Promise<void> {
  await tx.insert(packageCredits).values(entry);
}
