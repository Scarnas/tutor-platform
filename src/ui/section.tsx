import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A titled block of an app page, separated from the one above by a hairline. */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-line mt-12 border-t pt-8", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="text-2xl">{title}</h2>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** The h1 of an app page. Smaller than the editorial PageHeader used on the public site. */
export function AppPageHeader({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <header className="pt-10 md:pt-14">
      <h1 className="text-3xl md:text-4xl">{title}</h1>
      {lead ? <p className="max-w-measure text-ink-soft mt-3 text-lg">{lead}</p> : null}
      {children ? <div className="mt-6">{children}</div> : null}
    </header>
  );
}
