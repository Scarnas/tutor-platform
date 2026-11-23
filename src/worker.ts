import "dotenv/config";
import { PgBoss } from "pg-boss";
import { env } from "@/config/env";
import { deleteExpiredSiteEvents } from "@/features/insights/record";
import { expireStaleHolds } from "@/features/lessons/booking";
import { queueDueReminders } from "@/features/lessons/reminders";
import { deleteExpiredSessions } from "@/server/auth/session-maintenance";
import { closeDatabase } from "@/server/db/client";
import { deliverEmail, findStuckEmails } from "@/server/email/outbox";
import { queues, type EmailSendJob } from "@/server/jobs/queues";
import { logger } from "@/server/logger";
import { deleteExpiredRateLimits } from "@/server/rate-limit";

/**
 * The background worker: sends emails and runs the scheduled jobs. Start it next to the web
 * app with `npm run worker`. It needs nothing but the same PostgreSQL database.
 */
const boss = new PgBoss({ connectionString: env.DATABASE_URL });
boss.on("error", (error) => logger.error("worker.error", error));

const SWEEP_AFTER_MS = 2 * 60 * 1000;

async function sendEmailJob(emailEventId: string): Promise<void> {
  await deliverEmail(emailEventId);
}

/** Re-queues emails whose first hand-over to the worker was lost. */
async function sweepEmails(): Promise<void> {
  const stuck = await findStuckEmails(new Date(Date.now() - SWEEP_AFTER_MS));
  await Promise.all(
    stuck.map((emailEventId) =>
      boss.send(queues.emailSend, { emailEventId } satisfies EmailSendJob, {
        singletonKey: emailEventId,
        retryLimit: 5,
        retryBackoff: true,
      }),
    ),
  );
  if (stuck.length > 0) logger.info("worker.email_sweep", { requeued: stuck.length });
}

async function sendReminders(): Promise<void> {
  const queued = (await queueDueReminders(new Date())).filter((id): id is string => id !== null);
  await Promise.all(
    queued.map((emailEventId) =>
      boss.send(queues.emailSend, { emailEventId } satisfies EmailSendJob, {
        retryLimit: 5,
        retryBackoff: true,
      }),
    ),
  );
  if (queued.length > 0) logger.info("worker.reminders_queued", { count: queued.length });
}

async function releaseHolds(): Promise<void> {
  const released = await expireStaleHolds(new Date());
  if (released > 0) logger.info("worker.holds_released", { count: released });
}

async function cleanup(): Promise<void> {
  const now = new Date();
  await Promise.all([
    deleteExpiredSessions(now),
    deleteExpiredRateLimits(now),
    deleteExpiredSiteEvents(now),
  ]);
}

type ScheduledJob = { queue: string; cron: string; run: () => Promise<void> };

const scheduledJobs: ScheduledJob[] = [
  { queue: queues.emailSweep, cron: "* * * * *", run: sweepEmails },
  { queue: queues.lessonReminders, cron: "*/5 * * * *", run: sendReminders },
  { queue: queues.holdExpiry, cron: "*/5 * * * *", run: releaseHolds },
  { queue: queues.cleanup, cron: "17 3 * * *", run: cleanup },
];

async function main(): Promise<void> {
  await boss.start();

  await boss.createQueue(queues.emailSend);
  await boss.work<EmailSendJob>(queues.emailSend, { batchSize: 5 }, async (jobs) => {
    await Promise.all(jobs.map((job) => sendEmailJob(job.data.emailEventId)));
  });

  for (const job of scheduledJobs) {
    await boss.createQueue(job.queue);
    await boss.schedule(job.queue, job.cron, null, { tz: "Europe/Vilnius" });
    await boss.work(job.queue, async () => {
      try {
        await job.run();
      } catch (error) {
        logger.error("worker.job_failed", error, { queue: job.queue });
        throw error;
      }
    });
  }

  logger.info("worker.started", { queues: scheduledJobs.length + 1 });
}

async function shutdown(signal: string): Promise<void> {
  logger.info("worker.stopping", { signal });
  await boss.stop({ graceful: true });
  await closeDatabase();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

main().catch((error: unknown) => {
  logger.error("worker.start_failed", error);
  process.exit(1);
});
