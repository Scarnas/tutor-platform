import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type LinkHref = ComponentProps<typeof Link>["href"];

/** Views of one list switched by a query parameter, so each view has its own URL. */
export function TabLinks({
  label,
  tabs,
  current,
}: {
  label: string;
  tabs: readonly { key: string; label: string; href: LinkHref }[];
  current: string;
}) {
  return (
    <nav aria-label={label} className="border-line mt-8 overflow-x-auto border-b">
      <ul className="flex gap-6">
        {tabs.map((tab) => (
          <li key={tab.key} className="shrink-0">
            <Link
              href={tab.href}
              aria-current={tab.key === current ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-11 items-center border-b-2 text-sm whitespace-nowrap",
                tab.key === current
                  ? "border-ink text-ink font-semibold"
                  : "text-ink-soft hover:text-ink border-transparent",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
