"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { hhmm } from "@/lib/times";

/** Nothing to subscribe to: whether script runs never changes once it does. */
const subscribe = () => () => {};

/**
 * One day's choice (#276): a native picker, with a From and a To time box for
 * "From … to …". Without script both boxes always show, so a window can always
 * be given; once script runs, they show only for "From … to …", and are then
 * required, so a missing time is caught before the whole form is sent.
 *
 * Key it by its saved choice: React resets a form once its action finishes,
 * and an uncontrolled select goes back to the choice it was mounted with. A
 * key that changes with the saved value remounts it with the new one, and
 * the reset brings back `choice`, here as on screen.
 */
export function WindowPicker({
  id,
  name,
  label,
  options,
  choice,
  from,
  to,
}: {
  /** The picker's id; its time boxes add "-from" and "-to". */
  id: string;
  /** Its fields' names: `name`, `name-from` and `name-to`. */
  name: string;
  /** What it's for, read before each control: "Tuesday", "Tue 10 Dec". */
  label: string;
  /** The choices, "window" among them for "From … to …". */
  options: { value: string; label: string }[];
  choice: string;
  from?: string | null;
  to?: string | null;
}) {
  const [picked, setPicked] = useState(choice);
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const form = select.current?.form;
    if (!form) return;
    const reset = () => setPicked(choice);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [choice]);
  const scripted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const inWindow = picked === "window";
  return (
    <div className="flex flex-col gap-2">
      <Select ref={select} id={id} name={name} aria-label={label} defaultValue={choice} onChange={(event) => setPicked(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <div className="flex items-center gap-2" hidden={scripted && !inWindow}>
        <label htmlFor={`${id}-from`} className="text-sm text-fg-muted">
          From
        </label>
        <Input
          id={`${id}-from`}
          name={`${name}-from`}
          type="time"
          aria-label={`${label}, from`}
          defaultValue={from ? hhmm(from) : ""}
          required={scripted && inWindow}
          className="w-auto"
        />
        <label htmlFor={`${id}-to`} className="text-sm text-fg-muted">
          to
        </label>
        <Input
          id={`${id}-to`}
          name={`${name}-to`}
          type="time"
          aria-label={`${label}, to`}
          defaultValue={to ? hhmm(to) : ""}
          required={scripted && inWindow}
          className="w-auto"
        />
      </div>
    </div>
  );
}
