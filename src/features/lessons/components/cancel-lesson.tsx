import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { decideCancellation, type CancellationActor } from "@/domain/cancellation";
import { chargedCents } from "@/domain/pricing";
import { formatPrice } from "@/lib/format";
import { CancelLessonDialog } from "./cancel-lesson-dialog";

/** Works out what cancelling now would mean for this actor and renders the dialog trigger. */
export async function CancelLesson({
  lesson,
  actor,
}: {
  lesson: { id: string; status: string; startsAt: Date; priceCents: number; discountCents: number };
  actor: CancellationActor;
}) {
  const [t, common, locale] = await Promise.all([
    getTranslations("booking.cancel"),
    getTranslations("common"),
    getLocale(),
  ]);
  const hours = policy.cancellation.freeUntilHoursBefore;
  const outcome = decideCancellation({
    actor,
    startsAt: lesson.startsAt,
    now: new Date(),
    priceCents: chargedCents(lesson),
    policy: policy.cancellation,
  });

  const outcomeText =
    lesson.status === "requested"
      ? t("unpaidOutcome")
      : actor !== "guardian"
        ? t("tutorOutcome")
        : chargedCents(lesson) === 0
          ? t("noChargeOutcome")
          : outcome.isFree
            ? t("freeOutcome", { amount: formatPrice(outcome.refundCents, locale) })
            : outcome.refundCents === 0
              ? t("lateOutcome", { hours })
              : t("partialOutcome", { amount: formatPrice(outcome.refundCents, locale) });

  return (
    <CancelLessonDialog
      lessonId={lesson.id}
      labels={{
        open: t("open"),
        title: t("title"),
        outcome: outcomeText,
        reason: t("reason"),
        reasonHint: t("reasonHint"),
        optional: common("optional"),
        confirm: t("confirm"),
        pending: common("actions.saving"),
        keep: t("keep"),
        close: common("actions.close"),
      }}
    />
  );
}
