/** The state a server action returns to a form rendered with useActionState. */
export type FormState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      /** A message for the whole form. */
      message?: string;
      /** Messages per field name. */
      fieldErrors?: Record<string, string>;
      /** Submitted values, returned so the form keeps what the person typed. */
      values?: Record<string, string>;
    };

export const idleFormState: FormState = { status: "idle" };

export function fieldError(state: FormState, name: string): string | undefined {
  return state.status === "error" ? state.fieldErrors?.[name] : undefined;
}

export function fieldValue(state: FormState, name: string, fallback = ""): string {
  return state.status === "error" ? (state.values?.[name] ?? fallback) : fallback;
}
