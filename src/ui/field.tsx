import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const controlStyles =
  "block w-full min-h-12 rounded-sm border border-line-strong bg-surface px-3 py-2.5 text-base " +
  "text-ink placeholder:text-ink-soft transition-colors duration-150 ease-out " +
  "hover:border-ink aria-invalid:border-danger disabled:opacity-60";

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optionalLabel?: string;
  className?: string;
  children: ReactNode;
};

const hintId = (id: string) => `${id}-hint`;
const errorId = (id: string) => `${id}-error`;

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint && hintId(id), error && errorId(id)].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

function FieldShell({
  id,
  label,
  hint,
  error,
  optionalLabel,
  className,
  children,
}: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-ink text-sm font-medium">
        {label}
        {optionalLabel ? (
          <span className="text-ink-soft font-normal"> ({optionalLabel})</span>
        ) : null}
      </label>
      {hint ? (
        <p id={hintId(id)} className="text-ink-soft -mt-1 text-sm">
          {hint}
        </p>
      ) : null}
      {children}
      <FieldError id={errorId(id)} message={error} />
    </div>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-danger text-sm font-medium">
      {message}
    </p>
  );
}

type SharedProps = { label: string; hint?: string; error?: string; optionalLabel?: string };

export function TextField({
  label,
  hint,
  error,
  optionalLabel,
  className,
  id,
  name,
  ...props
}: SharedProps & ComponentProps<"input"> & { name: string }) {
  const fieldId = id ?? name;
  return (
    <FieldShell {...{ label, hint, error, optionalLabel, className }} id={fieldId}>
      <input
        id={fieldId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={controlStyles}
        {...props}
      />
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  optionalLabel,
  className,
  id,
  name,
  rows = 5,
  ...props
}: SharedProps & ComponentProps<"textarea"> & { name: string }) {
  const fieldId = id ?? name;
  return (
    <FieldShell {...{ label, hint, error, optionalLabel, className }} id={fieldId}>
      <textarea
        id={fieldId}
        name={name}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(controlStyles, "resize-y leading-relaxed")}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  optionalLabel,
  className,
  id,
  name,
  children,
  ...props
}: SharedProps & ComponentProps<"select"> & { name: string }) {
  const fieldId = id ?? name;
  return (
    <FieldShell {...{ label, hint, error, optionalLabel, className }} id={fieldId}>
      <select
        id={fieldId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(controlStyles, "pr-8")}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/** A checkbox or radio with its label on the right and a 44px hit area. */
export function ChoiceField({
  label,
  description,
  error,
  className,
  id,
  type = "checkbox",
  ...props
}: { label: ReactNode; description?: string; error?: string } & ComponentProps<"input">) {
  const fieldId = id ?? `${props.name}-${String(props.value ?? "on")}`;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={fieldId} className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input
          id={fieldId}
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId(fieldId) : undefined}
          className="accent-accent mt-0.5 size-5 shrink-0"
          {...props}
        />
        <span className="text-ink text-base">
          {label}
          {description ? <span className="text-ink-soft block text-sm">{description}</span> : null}
        </span>
      </label>
      <FieldError id={errorId(fieldId)} message={error} />
    </div>
  );
}

export function Fieldset({
  legend,
  legendClassName,
  hint,
  error,
  className,
  children,
}: {
  legend: string;
  /** Overrides the small default legend, for fieldsets that act as a step heading. */
  legendClassName?: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className={cn("flex flex-col gap-2", className)}>
      <legend tabIndex={-1} className={legendClassName ?? "text-ink mb-1 text-sm font-medium"}>
        {legend}
      </legend>
      {hint ? <p className="text-ink-soft text-sm">{hint}</p> : null}
      {children}
      <FieldError message={error} />
    </fieldset>
  );
}
