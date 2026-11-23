import type { ReactNode } from "react";

/** Shown where a list would be. Says what belongs here and how to put something in it. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="border-line border-t py-10">
      <p className="font-display text-ink text-xl">{title}</p>
      {children ? <div className="max-w-measure text-ink-soft mt-2">{children}</div> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
