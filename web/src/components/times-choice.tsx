"use client";

import { availabilityWords as words } from "@/words/availability";
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cx } from "@/lib/cx";
import { hhmm, windowProblem } from "@/lib/times";

/**
 * For a form's `onReset`: React resets a form once its action finishes (react.dev, "<form>"), a refused save's too,
 * which would lose every time typed. Key the form by what's saved, so a save starts it afresh.
 */
export const keepEntries = (event: FormEvent<HTMLFormElement>): void => event.preventDefault();

const box = "min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface px-2 text-base text-fg aria-invalid:border-danger";

/**
 * Its fields: `name` (the choice), `name-from` and `name-to`. A window with a
 * time missing, or that ends before it starts, stops the form being sent: the
 * browser tells each box in the way (`invalid`), even in a row folded away,
 * and the first takes focus once `onFix` has shown it.
 */
export function TimesChoice({
  name,
  label,
  options,
  choice,
  from,
  to,
  onChange,
  onFix,
}: {
  name: string;
  /** Read before each control: "Tuesday", "Tuesday 8 December". */
  label: string;
  /** "Window" among them, for "From – to". */
  options: { value: string; label: string }[];
  choice: string;
  from?: string | null;
  to?: string | null;
  onChange?: (value: { choice: string; from: string; to: string }) => void;
  onFix?: () => void;
}): ReactNode {
  const [picked, setPicked] = useState(choice);
  const errorId = useId();
  const [problem, setProblem] = useState(() => windowProblem(from, to));
  const [told, setTold] = useState(false);
  const fromBox = useRef<HTMLInputElement>(null);
  const toBox = useRef<HTMLInputElement>(null);
  const report = (next: string): void => onChange?.({ choice: next, from: fromBox.current?.value ?? "", to: toBox.current?.value ?? "" });

  // What was picked and typed before the page's script ran is read here once it does (ADR-0042).
  const readEarlier = useCallback((group: HTMLFieldSetElement | null) => {
    if (!group) return;
    setPicked((current) => group.querySelector<HTMLInputElement>("input:checked")?.value ?? current);
    setProblem(windowProblem(fromBox.current?.value, toBox.current?.value));
  }, []);

  useEffect(() => {
    fromBox.current?.setCustomValidity(problem === "no-start" ? words.problem[problem] : "");
    toBox.current?.setCustomValidity(problem && problem !== "no-start" ? words.problem[problem] : "");
  }, [problem]);

  function type(): void {
    const next = windowProblem(fromBox.current?.value, toBox.current?.value);
    setProblem(next);
    if (!next) setTold(false);
    report(picked);
  }

  /**
   * Not on the way from one box to the other: both may be changing. A time still missing waits for the save. Told only
   * once the tap or key that left is over: the message moves what's below it, and the tap would miss its button.
   */
  function leave(event: FocusEvent<HTMLDivElement>): void {
    if (problem !== "order" || event.currentTarget.contains(event.relatedTarget)) return;
    const over = new AbortController();
    const tell = (): void => {
      over.abort();
      setTold(true);
    };
    window.addEventListener("click", tell, { signal: over.signal });
    window.addEventListener("keyup", tell, { signal: over.signal });
  }

  function stopped(event: FormEvent<HTMLInputElement>): void {
    event.preventDefault();
    const input = event.currentTarget;
    const first = input.form?.querySelector("input:invalid") === input;
    flushSync(() => {
      setTold(true);
      if (first) onFix?.();
    });
    if (first) input.focus();
  }

  const error = told ? problem : null;
  const marked = (wrong: boolean): { "aria-invalid"?: true; "aria-describedby"?: string } =>
    wrong ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  const windowed = picked === "Window";
  return (
    <fieldset ref={readEarlier} className="flex min-w-0 flex-col gap-2">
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
      <div className="grid grid-cols-2 gap-2" hidden={!windowed} onBlur={leave}>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-fg-muted">
          {words.from}
          <input
            ref={fromBox}
            type="time"
            name={`${name}-from`}
            disabled={!windowed}
            onChange={type}
            onInvalid={stopped}
            aria-label={words.fromFor(label)}
            defaultValue={from ? hhmm(from) : ""}
            {...marked(error === "no-start")}
            className={box}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-fg-muted">
          {words.to}
          <input
            ref={toBox}
            type="time"
            name={`${name}-to`}
            disabled={!windowed}
            onChange={type}
            onInvalid={stopped}
            aria-label={words.toFor(label)}
            defaultValue={to ? hhmm(to) : ""}
            {...marked(error !== null && error !== "no-start")}
            className={box}
          />
        </label>
      </div>
      {windowed && error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {words.problem[error]}
        </p>
      )}
    </fieldset>
  );
}
