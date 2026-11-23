"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { track } from "@/features/insights/client";
import { useFormState } from "@/ui/action-form";
import { FieldError } from "@/ui/field";
import { fieldError } from "@/ui/form-state";
import type { SlotWeek } from "../slot-groups";

type Labels = { previousWeek: string; nextWeek: string; weekOf: string[]; noneOnDay: string };

const arrowButton =
  "flex size-11 items-center justify-center rounded-sm border border-line-strong text-ink " +
  "hover:bg-sunken disabled:opacity-40";

/**
 * One week of start times at a time, as radio buttons named "startsAt". Every week stays in
 * the DOM (hidden weeks are only hidden), so the chosen time is submitted whichever week is
 * showing.
 */
export function SlotPicker({
  weeks,
  labels,
  durationMinutes,
}: {
  weeks: SlotWeek[];
  labels: Labels;
  durationMinutes: number;
}) {
  const [week, setWeek] = useState(0);
  const reported = useRef(false);
  const reportSelection = () => {
    if (reported.current) return;
    reported.current = true;
    track("booking.slot_selected", { durationMinutes });
  };
  const error = fieldError(useFormState(), "startsAt");

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p aria-live="polite" className="tabular font-medium">
          {labels.weekOf[week]}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={arrowButton}
            aria-label={labels.previousWeek}
            disabled={week === 0}
            onClick={() => setWeek(week - 1)}
          >
            <CaretLeftIcon size={20} aria-hidden />
          </button>
          <button
            type="button"
            className={arrowButton}
            aria-label={labels.nextWeek}
            disabled={week === weeks.length - 1}
            onClick={() => setWeek(week + 1)}
          >
            <CaretRightIcon size={20} aria-hidden />
          </button>
        </div>
      </div>

      {weeks.map((current, index) => (
        <div key={current.label} hidden={index !== week} className="border-line mt-4 border-t">
          {current.days.map((day) => (
            <div
              key={day.date}
              className="border-line grid grid-cols-1 gap-x-6 gap-y-2 border-b py-4 sm:grid-cols-[15rem_1fr]"
            >
              <p className="tabular text-sm font-medium sm:pt-2.5">{day.label}</p>
              {day.slots.length === 0 ? (
                <p className="text-ink-soft text-sm sm:pt-2.5">{labels.noneOnDay}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {day.slots.map((slot) => (
                    <label key={slot.value} className="cursor-pointer">
                      <input
                        type="radio"
                        name="startsAt"
                        value={slot.value}
                        required
                        onChange={reportSelection}
                        className="peer sr-only"
                      />
                      <span className="tabular border-line-strong peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-accent hover:border-ink flex min-h-11 min-w-18 items-center justify-center rounded-sm border px-3 text-sm transition-colors duration-150 ease-out peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                        {slot.label}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
      <div className="mt-3">
        <FieldError message={error} />
      </div>
    </div>
  );
}
