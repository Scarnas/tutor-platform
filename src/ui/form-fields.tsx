"use client";

import type { ComponentProps } from "react";
import { useFormState } from "./action-form";
import { ChoiceField, Fieldset, SelectField, TextAreaField, TextField } from "./field";
import { fieldError, fieldValue } from "./form-state";

/** Field components wired to the surrounding ActionForm's errors and echoed values. */

export function FormTextField(props: ComponentProps<typeof TextField>) {
  const state = useFormState();
  const isSecret = props.type === "password";
  return (
    <TextField
      {...props}
      error={fieldError(state, props.name)}
      defaultValue={
        isSecret ? undefined : fieldValue(state, props.name, toText(props.defaultValue))
      }
    />
  );
}

/** A file picker. Browsers never restore a chosen file, so nothing is echoed back. */
export function FileField(props: Omit<ComponentProps<typeof TextField>, "type" | "defaultValue">) {
  const state = useFormState();
  return <TextField {...props} type="file" error={fieldError(state, props.name)} />;
}

export function FormTextAreaField(props: ComponentProps<typeof TextAreaField>) {
  const state = useFormState();
  return (
    <TextAreaField
      {...props}
      error={fieldError(state, props.name)}
      defaultValue={fieldValue(state, props.name, toText(props.defaultValue))}
    />
  );
}

/**
 * After an action React resets the form to its defaults. For a select, checkbox or radio a
 * default changed after mount is not picked up, so these controls are re-keyed on the echoed
 * value: a server-side error then shows what the person chose, not the initial state.
 */
export function FormSelectField(props: ComponentProps<typeof SelectField>) {
  const state = useFormState();
  const value = fieldValue(state, props.name, toText(props.defaultValue));
  return (
    <SelectField
      {...props}
      key={value}
      error={fieldError(state, props.name)}
      defaultValue={value}
    />
  );
}

/** A single checkbox, or one option of a radio group or checkbox group named "group[]". */
export function FormChoiceField({
  name,
  value = "on",
  defaultChecked = false,
  showError = true,
  ...props
}: ComponentProps<typeof ChoiceField> & { name: string; showError?: boolean }) {
  const state = useFormState();
  const key = name.endsWith("[]") ? name.slice(0, -2) : name;
  const echoed = state.status === "error" ? state.values?.[key] : undefined;
  const checked = echoed === undefined ? defaultChecked : echoed.split(",").includes(String(value));
  return (
    <ChoiceField
      {...props}
      key={String(checked)}
      name={name}
      value={value}
      defaultChecked={checked}
      error={showError ? fieldError(state, key) : undefined}
    />
  );
}

export function FormFieldset({
  name,
  ...props
}: ComponentProps<typeof Fieldset> & { name: string }) {
  return <Fieldset {...props} error={fieldError(useFormState(), name)} />;
}

function toText(value: ComponentProps<"input">["defaultValue"]): string {
  return value === undefined || value === null ? "" : String(value);
}
