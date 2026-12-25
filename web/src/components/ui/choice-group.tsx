"use client";

import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

interface Choice<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

/**
 * A row of radio buttons that reads as a segmented control. Real radios in a fieldset, so the group has a name and
 * arrow keys move between choices. Shared by the League setup form and the Social form.
 */
export function ChoiceGroup<T extends string>({
  name,
  legend,
  choices,
  value,
  onChange,
  hint,
  error,
}: {
  name: string;
  legend: string;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  hint?: string;
  error?: string;
}): ReactNode {
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex rounded-md border border-border-strong p-1">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cx(
              "flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-semibold",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
              value === choice.value ? "bg-accent text-accent-fg" : "text-fg",
              choice.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              disabled={choice.disabled}
              onChange={() => onChange(choice.value)}
              className="sr-only"
            />
            {choice.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
