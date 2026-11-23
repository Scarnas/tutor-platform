"use client";

import type { ComponentProps } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Item = { href: ComponentProps<typeof Link>["href"]; label: string };

/** Section links of a signed-in area. The current section is marked for assistive tech. */
export function AreaNav({ label, items }: { label: string; items: Item[] }) {
  const pathname = usePathname();
  const root = typeof items[0]?.href === "string" ? items[0].href : "";

  return (
    <nav aria-label={label} className="container-page overflow-x-auto">
      <ul className="flex gap-6">
        {items.map((item) => {
          const href = typeof item.href === "string" ? item.href : item.href.pathname;
          const current = href === root ? pathname === root : pathname.startsWith(href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center border-b-2 text-sm whitespace-nowrap",
                  current
                    ? "border-accent text-ink font-semibold"
                    : "text-ink-soft hover:text-ink border-transparent",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
