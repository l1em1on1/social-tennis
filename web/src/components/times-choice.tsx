"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { hhmm } from "@/lib/times";

/**
 * One choice of times: a row of radio buttons styled as a segmented control (the caller's options, e.g. "Usual", "Any
 * time", "From – to"), and a From and a To time box in two columns that fit a 320px screen. The time boxes
 * appear only for "From – to". They're never
 * `required`: a row folded away by its list would then block the save with no message, so the server checks instead.
 *
 * Its fields: `name` (the choice), `name-from` and `name-to`. Key it by its saved value: React resets a form once its
 * action finishes, and the radios go back to the choice they were mounted with; the boxes follow the reset.
 */
export function TimesChoice({
  name,
  label,
  options,
  choice,
  from,
  to,
  onChange,
}: {
  name: string;
  /** What it's for, read before each control: "Tuesday", "Tuesday 8 December". */
  label: string;
  /** The choices, "Window" among them for "From – to". */
  options: { value: string; label: string }[];
  choice: string;
  from?: string | null;
  to?: string | null;
  /** Told of each change, choice or times, so a summary beside it can follow. */
  onChange?: (value: { choice: string; from: string; to: string }) => void;
}): ReactNode {
  const [picked, setPicked] = useState(choice);
  const group = useRef<HTMLFieldSetElement>(null);
  const fromBox = useRef<HTMLInputElement>(null);
  const toBox = useRef<HTMLInputElement>(null);
  /** Tells the form around it what's chosen now, with the times as typed. */
  const report = (next: string): void => onChange?.({ choice: next, from: fromBox.current?.value ?? "", to: toBox.current?.value ?? "" });
  useEffect(() => {
    const form = group.current?.form;
    if (!form) return;
    /** Back to the choice it opened with, as its form is reset. */
    const reset = (): void => setPicked(choice);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [choice]);
  const windowed = picked === "Window";
  return (
    <fieldset ref={group} className="flex min-w-0 flex-col gap-2">
      <legend className="sr-only">{label}</legend>
      {/* Classes, not an inline style: the app's content security policy blocks style attributes. */}
      <div
        className={cx("grid overflow-hidden rounded-md border border-border-strong", options.length === 2 ? "grid-cols-2" : "grid-cols-3")}
      >
        {options.map((option, index) => (
          <label
            key={option.value}
            className={cx(
              "flex min-h-11 cursor-pointer items-center justify-center px-1 text-center text-sm font-semibold",
              "bg-surface text-fg has-[:checked]:bg-accent has-[:checked]:text-accent-fg",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ball",
              index > 0 && "border-l border-border-strong",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === choice}
              onChange={() => {
                setPicked(option.value);
                report(option.value);
              }}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2" hidden={!windowed}>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-fg-muted">
          From
          <input
            ref={fromBox}
            type="time"
            name={`${name}-from`}
            onChange={() => report(picked)}
            aria-label={`${label}, from`}
            defaultValue={from ? hhmm(from) : ""}
            className="min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface px-2 text-base text-fg"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-fg-muted">
          To
          <input
            ref={toBox}
            type="time"
            name={`${name}-to`}
            onChange={() => report(picked)}
            aria-label={`${label}, to`}
            defaultValue={to ? hhmm(to) : ""}
            className="min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface px-2 text-base text-fg"
          />
        </label>
      </div>
    </fieldset>
  );
}
