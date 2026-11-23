"use client";

import { createContext, useActionState, useContext, type ReactNode } from "react";
import { idleFormState, type FormState } from "./form-state";
import { Notice } from "./notice";

type FormAction = (previous: FormState, formData: FormData) => Promise<FormState>;

const FormStateContext = createContext<FormState>(idleFormState);

/** The latest state returned by the surrounding ActionForm's server action. */
export function useFormState(): FormState {
  return useContext(FormStateContext);
}

/**
 * A form bound to a server action. It shows the action's form-level message and gives the
 * connected fields inside it access to per-field errors and previously entered values.
 */
export function ActionForm({
  action,
  children,
  className,
  successTitle,
  hideOnSuccess = false,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  successTitle?: string;
  /** Replace the fields with the success message, for one-shot forms. */
  hideOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, idleFormState);
  const succeeded = state.status === "success";

  return (
    <FormStateContext value={state}>
      {succeeded ? (
        <Notice tone="success" title={successTitle} className="mb-6">
          {state.message}
        </Notice>
      ) : null}
      {succeeded && hideOnSuccess ? null : (
        <form action={formAction} className={className} noValidate>
          {state.status === "error" && state.message ? (
            <Notice tone="error">{state.message}</Notice>
          ) : null}
          {children}
        </form>
      )}
    </FormStateContext>
  );
}
