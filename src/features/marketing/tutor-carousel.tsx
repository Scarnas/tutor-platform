"use client";

import { CaretLeftIcon, CaretRightIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import Image from "next/image";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export type CarouselTutor = {
  id: string;
  slug: string;
  name: string;
  photoSrc: string;
  photoAlt: string;
  subjects: string[];
  price: string;
  about: string;
  experience: string;
  /** "Visas profilis: <name>", read out instead of the bare link text. */
  profileLabel: string;
};

export type CarouselLabels = {
  region: string;
  about: string;
  experience: string;
  profile: string;
  previous: string;
  next: string;
  pause: string;
  play: string;
};

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** How long each position is shown before the row moves one tutor to the left. */
const ADVANCE_MS = 5000;

const iconButton =
  "border-line bg-surface text-ink hover:bg-sunken flex size-11 items-center justify-center " +
  "rounded-full border transition-colors duration-150 ease-out";

/**
 * The home page's tutors as a row that moves one card to the left every few seconds and loops.
 * The cards are rendered twice so the loop has no visible jump: when the row reaches the first
 * copy of the second set, it is moved back to the identical first set without animation. The
 * second set is hidden from assistive technology and the keyboard. Moving stops on hover, on
 * focus, with the pause button, and entirely when the visitor prefers reduced motion.
 */
export function TutorCarousel({
  tutors,
  labels,
}: {
  tutors: CarouselTutor[];
  labels: CarouselLabels;
}) {
  const trackRef = useRef<HTMLUListElement>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  // The visitor's own pause or play wins; until then reduced motion keeps the row still.
  const [choice, setChoice] = useState<"paused" | "playing" | null>(null);
  const paused = choice ? choice === "paused" : reducedMotion;
  const [held, setHeld] = useState(false);
  const loops = tutors.length > 1;
  const items = loops ? [...tutors, ...tutors] : tutors;

  /** Distance between the starts of two neighbouring cards. */
  const step = useCallback(() => {
    const track = trackRef.current;
    const [first, second] = track
      ? Array.from(track.children as HTMLCollectionOf<HTMLElement>)
      : [];
    return first && second ? second.offsetLeft - first.offsetLeft : 0;
  }, []);

  const go = useCallback(
    (direction: 1 | -1) => {
      const track = trackRef.current;
      const width = step();
      if (!track || width === 0) return;
      let index = Math.round(track.scrollLeft / width);
      // Wrap within the duplicated sets before moving, so there is always a card to move to.
      if (direction === 1 && index >= tutors.length) index -= tutors.length;
      if (direction === -1 && index === 0) index = tutors.length;
      track.scrollTo({ left: index * width, behavior: "instant" });
      track.scrollTo({ left: (index + direction) * width, behavior: "smooth" });
    },
    [step, tutors.length],
  );

  // Once scrolling stops, a position in the second set is swapped for the same one in the first.
  // A short quiet period stands in for the scrollend event, which not every browser fires.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !loops) return;
    let timer: number | undefined;
    const settle = () => {
      const width = step();
      const setWidth = width * tutors.length;
      if (width > 0 && track.scrollLeft >= setWidth - 1) {
        track.scrollTo({ left: track.scrollLeft - setWidth, behavior: "instant" });
      }
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 150);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      track.removeEventListener("scroll", onScroll);
    };
  }, [loops, step, tutors.length]);

  useEffect(() => {
    if (!loops || paused || held) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) go(1);
    }, ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [go, held, loops, paused]);

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label={labels.region}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
    >
      {loops ? (
        <div className="mb-5 flex justify-end gap-2">
          <button
            type="button"
            className={iconButton}
            onClick={() => setChoice(paused ? "playing" : "paused")}
            aria-label={paused ? labels.play : labels.pause}
          >
            {paused ? <PlayIcon size={18} aria-hidden /> : <PauseIcon size={18} aria-hidden />}
          </button>
          <button
            type="button"
            className={iconButton}
            onClick={() => go(-1)}
            aria-label={labels.previous}
          >
            <CaretLeftIcon size={18} aria-hidden />
          </button>
          <button
            type="button"
            className={iconButton}
            onClick={() => go(1)}
            aria-label={labels.next}
          >
            <CaretRightIcon size={18} aria-hidden />
          </button>
        </div>
      ) : null}
      <ul
        ref={trackRef}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-6 overflow-x-auto px-4 pb-6 sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((tutor, index) => {
          const copy = index >= tutors.length;
          return (
            <li
              key={`${tutor.id}-${copy ? "copy" : "main"}`}
              aria-hidden={copy || undefined}
              inert={copy}
              className="w-[85%] shrink-0 snap-start sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]"
            >
              <TutorCard tutor={tutor} labels={labels} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TutorCard({ tutor, labels }: { tutor: CarouselTutor; labels: CarouselLabels }) {
  const sections = [
    { key: "about", label: labels.about, text: tutor.about },
    { key: "experience", label: labels.experience, text: tutor.experience },
  ].filter((section) => section.text.length > 0);
  const href = { pathname: "/tutor/[slug]", params: { slug: tutor.slug } } as const;

  return (
    <article className="bg-surface shadow-card flex h-full flex-col overflow-hidden rounded-lg">
      <Image
        src={tutor.photoSrc}
        alt={tutor.photoAlt}
        width={512}
        height={512}
        // Already resized and compressed when it was uploaded.
        unoptimized
        className="aspect-[4/3] w-full object-cover object-[center_30%]"
      />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl">
          <Link href={href} className="decoration-accent underline-offset-4 hover:underline">
            {tutor.name}
          </Link>
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {tutor.subjects.map((subject) => (
            <span
              key={subject}
              className="bg-sun-soft text-ink rounded-full px-3 py-1 text-sm font-medium"
            >
              {subject}
            </span>
          ))}
          <span className="tabular font-display text-accent-strong ml-auto">{tutor.price}</span>
        </div>

        {sections.length > 0 ? (
          <Tabs.Root defaultValue={sections[0]!.key} className="mt-5 flex flex-1 flex-col">
            <Tabs.List className="bg-sunken flex w-fit gap-1 rounded-full p-1">
              {sections.map((section) => (
                <Tabs.Trigger
                  key={section.key}
                  value={section.key}
                  className={cn(
                    "text-ink-soft min-h-9 rounded-full px-4 text-sm font-semibold transition-colors duration-150 ease-out",
                    "hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-accent-strong",
                  )}
                >
                  {section.label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            {sections.map((section) => (
              <Tabs.Content
                key={section.key}
                value={section.key}
                className="mt-3 min-h-[7.25rem] flex-1"
              >
                <p className="text-ink-soft line-clamp-5 text-sm leading-relaxed">{section.text}</p>
              </Tabs.Content>
            ))}
          </Tabs.Root>
        ) : (
          <div className="flex-1" />
        )}

        <Link
          href={href}
          aria-label={tutor.profileLabel}
          className="link mt-4 flex min-h-11 w-fit items-center text-sm font-medium"
        >
          {labels.profile}
        </Link>
      </div>
    </article>
  );
}
