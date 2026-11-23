import { cn } from "@/lib/cn";

type Tone = "neutral" | "positive" | "attention" | "muted";

const tones: Record<Tone, string> = {
  neutral: "border-line-strong text-ink",
  positive: "border-positive text-positive",
  attention: "border-accent text-accent",
  muted: "border-line text-ink-soft",
};

/** A status as words in a hairline box. Colour supports the label and never replaces it. */
export function StatusLabel({ tone = "neutral", children }: { tone?: Tone; children: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

const LESSON_TONES: Record<string, Tone> = {
  requested: "attention",
  confirmed: "positive",
  completed: "neutral",
  no_show: "neutral",
};

export function lessonStatusTone(status: string): Tone {
  return LESSON_TONES[status] ?? "muted";
}
