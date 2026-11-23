import { policy } from "@/config/policy";
import { site } from "@/config/site";

/** A paragraph, or a bulleted list when the block is an array. */
export type LegalBlock = string | readonly string[];
export type LegalSection = { title: string; blocks: LegalBlock[] };

/** Shown where a business detail in `site.ts` is still unknown. */
const NOT_SET = "[nenurodyta]";

function euros(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("lt-LT", {
    style: "currency",
    currency: policy.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

/** "45, 60 arba 90" */
function listWithOr(values: readonly (string | number)[]): string {
  if (values.length <= 1) return values.join("");
  return `${values.slice(0, -1).join(", ")} arba ${values.at(-1)}`;
}

function welcomeOfferText(): string {
  const percents: readonly number[] = policy.welcomeOffer.percentByLesson;
  const [first = 0, ...rest] = percents;
  const head =
    first === 100 ? "pirmoji pamoka nemokama" : `pirmajai pamokai taikoma ${first} % nuolaida`;
  if (rest.length === 0) return head;
  const tail = rest.every((percent) => percent === rest[0])
    ? `kitoms ${rest.length} pamokoms – ${rest[0]} % nuolaida`
    : `kitoms pamokoms – atitinkamai ${rest.join(", ")} % nuolaida`;
  return `${head}, ${tail}`;
}

/**
 * The values the legal texts quote. They come from `policy` and `site`, so the published rules
 * always match how the platform behaves; changing a number there changes the text too.
 */
export function legalValues(): Record<string, string | number> {
  const { cancellation, booking, pricing } = policy;
  return {
    entityName: site.legalEntity.name ?? NOT_SET,
    companyCode: site.legalEntity.companyCode ?? NOT_SET,
    address: site.legalEntity.address ?? NOT_SET,
    email: site.contactEmail ?? NOT_SET,
    freeHours: cancellation.freeUntilHoursBefore,
    lateFee: cancellation.lateFeePercent,
    commission: pricing.agencyCommissionPercent,
    tutorShare: 100 - pricing.agencyCommissionPercent,
    minRate: euros(pricing.minHourlyRateCents),
    maxRate: euros(pricing.maxHourlyRateCents),
    durations: listWithOr(booking.lessonDurationsMinutes),
    minLead: booking.minLeadHours,
    maxAdvance: booking.maxAdvanceDays,
    holdMinutes: booking.paymentHoldMinutes,
    seriesWeeks: booking.maxSeriesWeeks,
    packages: policy.packages
      .map((offer) => `už ${euros(offer.priceCents)} – ${euros(offer.creditCents)}`)
      .join(", "),
    welcome: welcomeOfferText(),
    maxDiscount: euros(policy.welcomeOffer.maxDiscountCents),
    loginAge: policy.consent.minimumStudentLoginAge,
    responseDays: policy.requests.responseBusinessDays,
    sessionDays: policy.auth.sessionDays,
    verifyHours: policy.auth.emailVerificationHours,
    statsMonths: policy.insights.retentionMonths,
  };
}

/** Replaces `{name}` with its value; an unknown name is left as written. */
export function fillLegalText(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** Pairs each section title with its filled-in body, in the order of `keys`. */
export function buildLegalSections(
  keys: readonly string[],
  titleOf: (key: string) => string,
  bodies: Record<string, LegalBlock[] | undefined>,
): LegalSection[] {
  const values = legalValues();
  return keys.map((key) => ({
    title: titleOf(key),
    blocks: (bodies[key] ?? []).map((block) =>
      typeof block === "string"
        ? fillLegalText(block, values)
        : block.map((item) => fillLegalText(item, values)),
    ),
  }));
}
