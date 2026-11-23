import Image from "next/image";
import { cn } from "@/lib/cn";

const sizes = {
  sm: { box: "size-12 text-base", pixels: 48 },
  md: { box: "size-20 text-2xl", pixels: 80 },
  lg: { box: "size-32 text-4xl", pixels: 128 },
} as const;

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("lt"))
    .join("");
}

/**
 * A tutor's portrait in a sized slot. Without an approved photo it shows initials, and the
 * accessible name then says so instead of pretending an image exists.
 */
export function PortraitSlot({
  name,
  label,
  photo,
  size = "md",
  className,
}: {
  name: string;
  /** Read out when there is no photo. */
  label: string;
  photo?: { id: string; alt: string } | null;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const { box, pixels } = sizes[size];
  if (photo) {
    return (
      <Image
        src={`/api/tutor-photos/${photo.id}`}
        alt={photo.alt}
        width={pixels}
        height={pixels}
        // Already resized and compressed when it was uploaded.
        unoptimized
        className={cn("border-line shrink-0 rounded-full border object-cover", box, className)}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "border-line bg-sunken flex shrink-0 items-center justify-center rounded-full border",
        "font-display text-ink-soft select-none",
        box,
        className,
      )}
    >
      <span aria-hidden>{initialsOf(name)}</span>
    </div>
  );
}
