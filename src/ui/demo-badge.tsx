/** Marks seeded demo content wherever it appears, so it is never mistaken for a real record. */
export function DemoBadge({ label }: { label: string }) {
  return (
    <span className="border-line-strong text-ink-soft inline-block rounded-sm border px-2 py-0.5 text-xs font-medium">
      {label}
    </span>
  );
}
