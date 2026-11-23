import type { Executor } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";

export type AuditAction =
  | "tutor.approved"
  | "tutor.rejected"
  | "tutor.suspended"
  | "tutor.reinstated"
  | "request.matched"
  | "request.status_changed"
  | "lesson.cancelled"
  | "lesson.completed"
  | "lesson.marked_no_show"
  | "payment.refunded"
  | "credit.adjusted"
  | "review.published"
  | "review.rejected"
  | "photo.approved"
  | "photo.rejected"
  | "promo.created"
  | "promo.activated"
  | "promo.deactivated"
  | "user.suspended"
  | "user.reinstated";

/** Records an admin action. Metadata holds ids and amounts only, never personal data. */
export async function recordAudit(
  executor: Executor,
  entry: {
    actorUserId: string;
    action: AuditAction;
    entityType:
      | "tutor_profile"
      | "request"
      | "lesson"
      | "payment"
      | "guardian"
      | "review"
      | "user"
      | "promo_code";
    entityId: string;
    metadata?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  await executor.insert(auditLog).values(entry);
}
