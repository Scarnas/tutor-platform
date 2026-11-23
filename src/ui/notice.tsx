import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "error";

const tones: Record<Tone, string> = {
  info: "border-line-strong",
  success: "border-positive",
  error: "border-danger",
};

/** An inline message. Errors are announced immediately, everything else politely. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("bg-surface border-l-2 py-3 pr-4 pl-4 text-base", tones[tone], className)}
    >
      {title ? <p className="text-ink font-medium">{title}</p> : null}
      {children ? <div className="text-ink-soft">{children}</div> : null}
    </div>
  );
}
