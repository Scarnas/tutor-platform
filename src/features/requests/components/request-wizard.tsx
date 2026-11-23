"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { track } from "@/features/insights/client";
import { useFormState } from "@/ui/action-form";
import { Button } from "@/ui/button";
import { SubmitButton } from "@/ui/submit-button";
import { REQUEST_STEPS } from "../schema";

type Labels = {
  /** "{step} žingsnis iš {total}" with the numbers already filled in, one per step. */
  progress: string[];
  back: string;
  next: string;
  submit: string;
  pending: string;
};

function stepWithError(fieldErrors: Record<string, string> | undefined): number | null {
  if (!fieldErrors) return null;
  const index = REQUEST_STEPS.findIndex((fields) =>
    fields.some((field) => Object.hasOwn(fieldErrors, field)),
  );
  return index === -1 ? null : index;
}

/** Without JavaScript every step is shown and only the submit button remains. */
const NO_SCRIPT_STYLES = `
  [data-wizard-step][hidden] { display: block !important; }
  [data-wizard-progress], [data-wizard-nav] { display: none !important; }
  [data-wizard-submit][hidden] { display: block !important; }
`;

/**
 * Shows the request form one step at a time. The steps are plain fieldsets inside one form, and
 * the stepped layout is what the server renders, so nothing moves when the page hydrates. Each
 * step is checked with the browser's own validation before moving on; the server validates
 * everything again.
 */
export function RequestWizard({ steps, labels }: { steps: ReactNode[]; labels: Labels }) {
  const state = useFormState();
  const [current, setCurrent] = useState(0);
  const [handledState, setHandledState] = useState(state);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const last = steps.length - 1;

  // Each step is reported the first time it is reached, which shows where people stop.
  const furthest = useRef(-1);
  useEffect(() => {
    if (current <= furthest.current) return;
    furthest.current = current;
    track("request.step", { step: current + 1 });
  }, [current]);

  // When the server returns field errors, open the first step that has one.
  if (state !== handledState) {
    setHandledState(state);
    const failing = stepWithError(state.status === "error" ? state.fieldErrors : undefined);
    if (failing !== null) setCurrent(failing);
  }

  function goTo(step: number) {
    setCurrent(step);
    requestAnimationFrame(() => stepRefs.current[step]?.querySelector("legend")?.focus());
  }

  function goNext() {
    const fields =
      stepRefs.current[current]?.querySelectorAll<HTMLInputElement>("input, select, textarea");
    const firstInvalid = [...(fields ?? [])].find((field) => !field.checkValidity());
    if (firstInvalid) {
      firstInvalid.reportValidity();
      return;
    }
    goTo(current + 1);
  }

  return (
    <>
      <noscript>
        <style>{NO_SCRIPT_STYLES}</style>
      </noscript>
      <p
        data-wizard-progress
        aria-live="polite"
        className="tabular text-ink-soft text-sm font-medium"
      >
        {labels.progress[current]}
      </p>
      {steps.map((step, index) => (
        <div
          key={index}
          data-wizard-step
          ref={(element) => {
            stepRefs.current[index] = element;
          }}
          hidden={index !== current}
        >
          {step}
        </div>
      ))}
      <div className="border-line flex flex-wrap items-center gap-4 border-t pt-6">
        {current > 0 ? (
          <Button data-wizard-nav variant="secondary" onClick={() => goTo(current - 1)}>
            {labels.back}
          </Button>
        ) : null}
        {current < last ? (
          <Button data-wizard-nav onClick={goNext}>
            {labels.next}
          </Button>
        ) : null}
        <div data-wizard-submit hidden={current < last}>
          <SubmitButton pendingLabel={labels.pending}>{labels.submit}</SubmitButton>
        </div>
      </div>
    </>
  );
}
