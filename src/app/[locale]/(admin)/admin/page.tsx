import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { queueCounts } from "@/features/admin/reports";
import { countOpenRequests } from "@/features/admin/requests";
import { listPastLessons } from "@/features/lessons/queries";
import { Link } from "@/i18n/navigation";
import { requireArea } from "@/server/authz/guard";
import { AppPageHeader, Section } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin", { locale: await getLocale() });
}

export default async function AdminOverviewPage() {
  const [, t] = await Promise.all([requireArea("admin"), getTranslations("admin.overview")]);
  const [openRequests, counts, past] = await Promise.all([
    countOpenRequests(),
    queueCounts(),
    listPastLessons({ all: true }, new Date(), 200),
  ]);
  const toClose = past.filter((lesson) => lesson.status === "confirmed").length;

  const queues = [
    { key: "openRequests", count: openRequests, href: "/admin/requests" },
    { key: "applications", count: counts.applications, href: "/admin/applications" },
    {
      key: "photos",
      count: counts.photos,
      href: { pathname: "/admin/applications", query: { rodyti: "photos" } },
    },
    { key: "reviews", count: counts.reviews, href: "/admin/reviews" },
    { key: "toClose", count: toClose, href: "/admin/lessons" },
  ] as const;

  return (
    <>
      <AppPageHeader title={t("title")} />
      <Section title={t("waiting")}>
        <ul className="border-line max-w-[40rem] border-t">
          {queues.map((queue) => (
            <li
              key={queue.key}
              className="border-line flex items-center justify-between gap-4 border-b py-4"
            >
              <p className={queue.count > 0 ? "tabular font-medium" : "tabular text-ink-soft"}>
                {t(queue.key, { count: queue.count })}
              </p>
              <Link href={queue.href} className="link flex min-h-11 items-center text-sm">
                {t("open")}
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
