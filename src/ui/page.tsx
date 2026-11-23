import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The h1 block of a page: title and an optional lead paragraph, left-aligned. */
export function PageHeader({
  title,
  lead,
  children,
  className,
}: {
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("pt-12 pb-10 md:pt-20 md:pb-14", className)}>
      <h1 className="max-w-[20ch] text-3xl md:text-4xl lg:text-5xl">{title}</h1>
      {lead ? <p className="max-w-measure text-ink-soft mt-5 text-lg md:text-xl">{lead}</p> : null}
      {children ? <div className="mt-8">{children}</div> : null}
    </header>
  );
}

export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "max-w-measure text-ink [&_a]:link text-base [&_h2]:mt-12 [&_h2]:mb-3 [&_h2]:text-2xl",
        "[&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-xl [&_li]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5",
        "[&_p]:mt-4 [&_ul]:list-disc [&_ul]:pl-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Term and value pairs. Side by side on wide screens, or always stacked in a narrow column.
 */
export function DefinitionList({
  items,
  stacked = false,
  className,
}: {
  items: readonly { term: string; value: ReactNode }[];
  stacked?: boolean;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-1",
        stacked ? "gap-y-4" : "gap-x-8 gap-y-5 sm:grid-cols-[12rem_1fr]",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.term} className={stacked ? "flex flex-col gap-0.5" : "contents"}>
          <dt className="text-ink-soft text-sm sm:pt-0.5">{item.term}</dt>
          <dd className="text-ink text-base">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
