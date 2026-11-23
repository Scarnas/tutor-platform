import {
  ArrowCounterClockwiseIcon,
  CalendarCheckIcon,
  CaretDownIcon,
  ChatsCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  LockKeyIcon,
  PaperPlaneTiltIcon,
  ShieldCheckIcon,
  StudentIcon,
  TagIcon,
  UserCircleCheckIcon,
} from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { testimonials } from "@/content/lt/testimonials";
import { getPageMeta } from "@/content/meta";
import {
  FeaturedTutorCards,
  HeroTutors,
  pickHeroTutors,
} from "@/features/marketing/featured-tutors";
import { Reviews } from "@/features/marketing/reviews";
import { TeachingTimetable } from "@/features/marketing/teaching-timetable";
import {
  getPublicRateRange,
  listFeaturedTutors,
  listSubjectOverview,
} from "@/features/tutors/queries";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { formatPriceCompact } from "@/lib/format";
import { ButtonLink } from "@/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/", { locale: await getLocale() });
}

/** The hero shows this many tutor profiles, or the timetable while there are fewer. */
const HERO_TUTORS = 3;
/** Every real tutor with a photo appears in the tutors section, up to this many. */
const FEATURED_TUTORS = 12;

const STEPS = [
  { key: "request", Icon: PaperPlaneTiltIcon },
  { key: "match", Icon: UserCircleCheckIcon },
  { key: "book", Icon: CalendarCheckIcon },
  { key: "lesson", Icon: StudentIcon },
] as const;

const VETTING = [
  { key: "approval", Icon: ShieldCheckIcon, tint: "bg-teal-soft text-teal" },
  { key: "contact", Icon: LockKeyIcon, tint: "bg-sun-soft text-accent-strong" },
  { key: "reviews", Icon: ChatsCircleIcon, tint: "bg-accent-soft text-accent-strong" },
] as const;

/** Subject tiles cycle through the soft tints so the grid reads as colourful, not as a list. */
const TILE_TINTS = ["bg-accent-soft", "bg-teal-soft", "bg-sun-soft"] as const;

const FAQ_ITEMS = [
  ["tutors", "match"],
  ["tutors", "change"],
  ["lessons", "online"],
  ["lessons", "length"],
  ["lessons", "cancel"],
] as const;

const sectionTitle = "text-3xl md:text-[2.75rem] md:leading-[1.05]";

export default async function HomePage() {
  const [t, cta, domain, faq, locale, subjects, rateRange, tutors] = await Promise.all([
    getTranslations("public.home"),
    getTranslations("public.cta"),
    getTranslations("domain"),
    getTranslations("public.faq"),
    getLocale(),
    listSubjectOverview(),
    getPublicRateRange(),
    listFeaturedTutors(FEATURED_TUTORS),
  ]);
  const days = policy.requests.responseBusinessDays;
  const hours = policy.cancellation.freeUntilHoursBefore;
  const heroTutors = pickHeroTutors(tutors, HERO_TUTORS);
  const showHeroTutors = heroTutors.length === HERO_TUTORS;
  const faqValues = {
    durations: policy.booking.lessonDurationsMinutes.join(", "),
    hours,
    age: policy.consent.minimumStudentLoginAge,
  };

  const facts = [
    { key: "vetted", values: {}, Icon: ShieldCheckIcon },
    { key: "reply", values: { days }, Icon: ClockIcon },
    { key: "cancel", values: { hours }, Icon: ArrowCounterClockwiseIcon },
    ...(rateRange
      ? [
          {
            key: "price",
            values: { price: formatPriceCompact(rateRange.minCents, locale) },
            Icon: TagIcon,
          },
        ]
      : []),
  ] as const;

  const heroPoints = [
    t("hero.points.reply", { days }),
    t("hero.points.cancel", { hours }),
    t("hero.points.format"),
  ];

  return (
    <>
      <section className="overflow-hidden">
        <div className="container-page grid grid-cols-1 gap-12 py-12 md:py-20 lg:grid-cols-12 lg:items-center lg:gap-8">
          <div className="lg:col-span-6">
            <p className="bg-accent-soft text-accent-strong inline-block rounded-full px-4 py-1.5 text-sm font-semibold">
              {t("hero.badge")}
            </p>
            <h1 className="mt-5 text-[2.5rem] leading-[1.02] wrap-break-word sm:text-5xl lg:text-[4.25rem]">
              {t("title")}
            </h1>
            <p className="text-ink-soft mt-6 max-w-[40ch] text-lg md:text-xl">{t("lead")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <ButtonLink href="/request">{cta("request")}</ButtonLink>
              <Link href="/tutors" className="link flex min-h-11 items-center font-medium">
                {cta("browseTutors")}
              </Link>
            </div>
            <ul className="mt-8 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {heroPoints.map((point) => (
                <li key={point} className="text-ink flex items-center gap-2 text-sm font-medium">
                  <CheckCircleIcon size={20} weight="fill" aria-hidden className="text-teal" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 xl:col-span-5 xl:col-start-8">
            {showHeroTutors ? <HeroTutors tutors={heroTutors} /> : <TeachingTimetable />}
          </div>
        </div>
      </section>

      <section aria-label={t("facts.label")} className="container-page pb-16 md:pb-24">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
          {facts.map(({ key, values, Icon }) => (
            <div key={key} className="bg-sunken rounded-lg p-5">
              <dt className="text-ink flex items-center gap-3 text-lg font-bold tracking-tight sm:flex-col sm:items-start">
                <Icon size={28} aria-hidden className="text-accent shrink-0" />
                {t(`facts.${key}.title`, values)}
              </dt>
              <dd className="text-ink-soft mt-1">{t(`facts.${key}.body`, values)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {tutors.length > 0 ? (
        <section aria-labelledby="tutors-title" className="bg-sunken">
          <div className="container-page py-16 md:py-24">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 id="tutors-title" className={sectionTitle}>
                  {t("tutors.title")}
                </h2>
                <p className="max-w-measure text-ink-soft mt-4 text-lg">{t("tutors.lead")}</p>
              </div>
              <Link href="/tutors" className="link flex min-h-11 shrink-0 items-center font-medium">
                {t("tutors.all")}
              </Link>
            </div>
            <div className="mt-10">
              <FeaturedTutorCards tutors={tutors} />
            </div>
          </div>
        </section>
      ) : null}

      {testimonials.length > 0 ? (
        <section aria-labelledby="reviews-title">
          <div className="container-page py-16 md:py-24">
            <h2 id="reviews-title" className={sectionTitle}>
              {t("reviews.title")}
            </h2>
            <p className="max-w-measure text-ink-soft mt-4 text-lg">{t("reviews.lead")}</p>
            <Reviews reviews={testimonials} />
          </div>
        </section>
      ) : null}

      <section aria-labelledby="steps-title" className="bg-sunken">
        <div className="container-page py-16 md:py-24">
          <h2 id="steps-title" className={cn(sectionTitle, "max-w-[18ch]")}>
            {t("steps.title")}
          </h2>
          <p className="max-w-measure text-ink-soft mt-4 text-lg">{t("steps.lead")}</p>
          <ol className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ key, Icon }, index) => (
              <li key={key} className="border-line bg-surface rounded-lg border p-6">
                <div className="flex items-center justify-between">
                  <span className="bg-accent text-on-accent tabular flex size-10 items-center justify-center rounded-full text-lg font-bold">
                    {index + 1}
                  </span>
                  <Icon size={32} aria-hidden className="text-teal" />
                </div>
                <h3 className="mt-5 text-xl">{t(`steps.items.${key}.title`)}</h3>
                <p className="text-ink-soft mt-2">{t(`steps.items.${key}.body`, { days })}</p>
              </li>
            ))}
          </ol>
          <Link
            href="/how-it-works"
            className="link mt-8 flex min-h-11 w-fit items-center font-medium"
          >
            {t("steps.more")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="subjects-title">
        <div className="container-page py-16 md:py-24">
          <h2 id="subjects-title" className={sectionTitle}>
            {t("subjects.title")}
          </h2>
          <p className="max-w-measure text-ink-soft mt-4 text-lg">{t("subjects.lead")}</p>
          <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {subjects.map((subject, index) => (
              <li key={subject.key}>
                <Link
                  href={{ pathname: "/tutors/[subject]", params: { subject: subject.slug } }}
                  className={cn(
                    "text-ink flex h-full min-h-24 flex-col justify-between gap-2 rounded-lg p-4 sm:p-5",
                    "transition-transform duration-150 ease-out hover:-translate-y-0.5",
                    TILE_TINTS[index % TILE_TINTS.length],
                  )}
                >
                  <span className="text-lg font-bold tracking-tight sm:text-xl">
                    {domain(`subjects.${subject.key}`)}
                  </span>
                  {subject.fromRateCents !== null ? (
                    <span className="tabular text-ink-soft text-sm">
                      {t("subjects.from", {
                        price: formatPriceCompact(subject.fromRateCents, locale),
                      })}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/subjects" className="link mt-8 flex min-h-11 w-fit items-center font-medium">
            {t("subjects.all")}
          </Link>
        </div>
      </section>

      {showHeroTutors ? (
        <section aria-labelledby="schedule-title" className="bg-sunken">
          <div className="container-page grid grid-cols-1 gap-10 py-16 md:py-24 lg:grid-cols-12 lg:items-center lg:gap-8">
            <div className="lg:col-span-5">
              <h2 id="schedule-title" className={sectionTitle}>
                {t("schedule.title")}
              </h2>
              <p className="text-ink-soft mt-4 text-lg">{t("schedule.lead")}</p>
            </div>
            <div className="lg:col-span-6 lg:col-start-7">
              <TeachingTimetable />
            </div>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="vetting-title">
        <div className="container-page py-16 md:py-24">
          <h2 id="vetting-title" className={cn(sectionTitle, "max-w-[18ch]")}>
            {t("vetting.title")}
          </h2>
          <ul className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {VETTING.map(({ key, Icon, tint }) => (
              <li key={key} className="border-line bg-surface rounded-lg border p-6">
                <span className={cn("flex size-12 items-center justify-center rounded-full", tint)}>
                  <Icon size={26} aria-hidden />
                </span>
                <h3 className="mt-5 text-xl">{t(`vetting.cards.${key}`)}</h3>
                <p className="text-ink-soft mt-2">{t(`vetting.paragraphs.${key}`)}</p>
              </li>
            ))}
          </ul>
          <Link
            href="/become-a-tutor"
            className="link mt-8 flex min-h-11 w-fit items-center font-medium"
          >
            {t("vetting.apply")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="faq-title" className="bg-sunken">
        <div className="container-page grid grid-cols-1 gap-x-8 gap-y-8 py-16 md:py-24 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="faq-title" className={sectionTitle}>
              {t("faq.title")}
            </h2>
            <Link href="/faq" className="link mt-5 flex min-h-11 w-fit items-center font-medium">
              {t("faq.all")}
            </Link>
          </div>
          <div className="flex flex-col gap-3 lg:col-span-7 lg:col-start-6">
            {FAQ_ITEMS.map(([group, item]) => (
              <details key={item} className="group bg-surface rounded-lg px-5">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {faq(`groups.${group}.items.${item}.q`)}
                  <CaretDownIcon
                    size={20}
                    aria-hidden
                    className="text-accent shrink-0 transition-transform duration-200 ease-out group-open:rotate-180"
                  />
                </summary>
                <p className="max-w-measure text-ink-soft pb-5">
                  {faq(`groups.${group}.items.${item}.a`, faqValues)}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-title" className="container-page py-16 md:py-24">
        <div className="band flex flex-col gap-6 rounded-xl px-6 py-12 md:flex-row md:items-center md:justify-between md:px-12 md:py-16">
          <div>
            <h2 id="closing-title" className={sectionTitle}>
              {t("closing.title")}
            </h2>
            <p className="max-w-measure text-on-band-soft mt-4 text-lg">
              {t("closing.body", { days })}
            </p>
          </div>
          <ButtonLink href="/request" variant="inverse" className="self-start md:self-auto">
            {cta("request")}
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
