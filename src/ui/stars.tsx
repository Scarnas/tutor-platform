import { StarIcon } from "@phosphor-icons/react/dist/ssr";

/**
 * A star rating in gold. Each star is a gold fill under a darker gold outline, so the shape keeps
 * 3:1 contrast on light backgrounds. The rating itself is read out from `label`.
 */
export function Stars({
  rating,
  label,
  size = 18,
}: {
  rating: number;
  label: string;
  size?: number;
}) {
  return (
    <span role="img" aria-label={label} className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} aria-hidden className="relative inline-flex">
          <StarIcon
            size={size}
            weight="fill"
            className={index < rating ? "text-gold" : "text-line"}
          />
          <StarIcon size={size} weight="regular" className="text-gold-strong absolute inset-0" />
        </span>
      ))}
    </span>
  );
}
