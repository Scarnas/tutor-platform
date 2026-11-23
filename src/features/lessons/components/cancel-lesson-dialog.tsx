"use client";

import { XIcon } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { ActionForm } from "@/ui/action-form";
import { Button, buttonStyles } from "@/ui/button";
import { FormTextAreaField } from "@/ui/form-fields";
import { SubmitButton } from "@/ui/submit-button";
import { cancelLessonAction } from "../actions";

type Labels = {
  open: string;
  title: string;
  /** What cancelling right now will cost or return, worked out on the server. */
  outcome: string;
  reason: string;
  reasonHint: string;
  optional: string;
  confirm: string;
  pending: string;
  keep: string;
  close: string;
};

/** Confirms a cancellation in a dialog that states the financial outcome before the button. */
export function CancelLessonDialog({ lessonId, labels }: { lessonId: string; labels: Labels }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={buttonStyles({ variant: "danger", size: "sm" })}>
        {labels.open}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade-in bg-ink/40 fixed inset-0 z-30" />
        <Dialog.Content
          aria-describedby="cancel-outcome"
          className="animate-sheet-in border-line-strong bg-paper fixed inset-x-4 top-[10dvh] z-40 mx-auto max-h-[80dvh] max-w-[32rem] overflow-y-auto rounded-sm border p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="font-display text-2xl">{labels.title}</Dialog.Title>
            <Dialog.Close
              aria-label={labels.close}
              className="text-ink -mt-2 -mr-2 flex size-11 items-center justify-center rounded-sm"
            >
              <XIcon size={20} aria-hidden />
            </Dialog.Close>
          </div>
          <p id="cancel-outcome" className="text-ink mt-3">
            {labels.outcome}
          </p>
          <ActionForm
            action={cancelLessonAction}
            className="mt-6 flex flex-col gap-6"
            hideOnSuccess
          >
            <input type="hidden" name="lessonId" value={lessonId} />
            <FormTextAreaField
              name="reason"
              label={labels.reason}
              optionalLabel={labels.optional}
              hint={labels.reasonHint}
              rows={3}
              maxLength={500}
            />
            <div className="flex flex-wrap gap-3">
              <SubmitButton variant="danger" pendingLabel={labels.pending}>
                {labels.confirm}
              </SubmitButton>
              <Dialog.Close asChild>
                <Button variant="secondary">{labels.keep}</Button>
              </Dialog.Close>
            </div>
          </ActionForm>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
