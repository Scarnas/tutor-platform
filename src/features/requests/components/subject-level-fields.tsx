"use client";

import { useState } from "react";
import { useFormState } from "@/ui/action-form";
import { fieldValue } from "@/ui/form-state";
import { FormSelectField } from "@/ui/form-fields";

type Option = { value: string; label: string };

/**
 * The request's subject and class. University subjects are taught to students only, so for
 * them the class field gives way to a short note and the university level is sent instead.
 */
export function SubjectLevelFields({
  subjects,
  levels,
  universityLevel,
  defaultSubject,
  labels,
}: {
  subjects: (Option & { university: boolean })[];
  levels: Option[];
  universityLevel: number;
  defaultSubject: string;
  labels: { subject: string; level: string; choose: string; levelUniversity: string };
}) {
  const state = useFormState();
  const [subject, setSubject] = useState(fieldValue(state, "subject", defaultSubject));
  const university = subjects.some((option) => option.value === subject && option.university);

  return (
    <>
      <FormSelectField
        name="subject"
        label={labels.subject}
        defaultValue={defaultSubject}
        onChange={(event) => setSubject(event.currentTarget.value)}
        required
      >
        <option value="" disabled>
          {labels.choose}
        </option>
        {subjects.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </FormSelectField>
      {university ? (
        <div>
          <input type="hidden" name="level" value={universityLevel} />
          <p className="text-ink-soft text-sm">{labels.levelUniversity}</p>
        </div>
      ) : (
        <FormSelectField name="level" label={labels.level} defaultValue="" required>
          <option value="" disabled>
            {labels.choose}
          </option>
          {levels.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </FormSelectField>
      )}
    </>
  );
}
