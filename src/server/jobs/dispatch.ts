import { PgBoss } from "pg-boss";
import { env } from "@/config/env";
import { logger } from "@/server/logger";
import { queues, type EmailSendJob } from "./queues";

const globalForBoss = globalThis as typeof globalThis & { tutorbaseBoss?: Promise<PgBoss> };

/**
 * A send-only pg-boss client for the web process. The worker (src/worker.ts) owns the schema,
 * the schedules and the maintenance loops; this instance only inserts jobs.
 */
function getSender(): Promise<PgBoss> {
  globalForBoss.tutorbaseBoss ??= (async () => {
    const boss = new PgBoss({
      connectionString: env.DATABASE_URL,
      max: 2,
      supervise: false,
      schedule: false,
      migrate: false,
    });
    boss.on("error", (error) => logger.error("jobs.sender_error", error));
    await boss.start();
    return boss;
  })();
  return globalForBoss.tutorbaseBoss;
}

/**
 * Asks the worker to send queued emails now. Best effort by design: the rows are already
 * committed, and the worker's sweep picks up anything this call fails to hand over.
 */
export async function dispatchEmails(emailEventIds: readonly (string | null)[]): Promise<void> {
  const ids = emailEventIds.filter((id): id is string => id !== null);
  if (ids.length === 0) return;
  try {
    const boss = await getSender();
    await Promise.all(
      ids.map((emailEventId) =>
        boss.send(queues.emailSend, { emailEventId } satisfies EmailSendJob, {
          retryLimit: 5,
          retryBackoff: true,
        }),
      ),
    );
  } catch (error) {
    globalForBoss.tutorbaseBoss = undefined;
    logger.warn("jobs.dispatch_deferred", {
      count: ids.length,
      reason: error instanceof Error ? error.name : "UnknownError",
    });
  }
}
