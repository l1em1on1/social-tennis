"use client";

import { comboboxWords as words } from "@/words/controls";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { FieldControlProps } from "./field";
import { controlClasses } from "./field";

interface ComboboxOption {
  value: string;
  label: string;
  /** Shown beside the label in the list. Never in the box, nor matched. */
  detail?: string;
}

interface ComboboxProps extends FieldControlProps {
  /**
   * The field the chosen option's value is submitted as; empty when nothing is
   * chosen.
   */
  name: string;
  options: ComboboxOption[];
  placeholder?: string;
  /** The suggestions list's accessible name, e.g. "Players". */
  listLabel?: string;
  /** For a list too long to hold: `options` are then whatever the text so far finds. */
  onType?: (text: string) => void;
  /** While `options` still answer an earlier text: a typed name isn't taken from them. */
  looking?: boolean;
  /** When the typed text matches nothing. */
  noMatches?: string;
  /** Asked of the browser on submit when text is typed but nothing is chosen. */
  pickMessage?: string;
}

const matches = (option: ComboboxOption, text: string): boolean => option.label.toLowerCase().includes(text.trim().toLowerCase());

/**
 * Submits the chosen option's value, never the text: the ARIA combobox pattern,
 * list autocomplete with manual selection (WAI-ARIA APG). Focus stays in the
 * box; `aria-activedescendant` points at the highlighted option. Use inside a
 * Field. Typed text that names no option is refused on submit, so a half-typed
 * name is never taken as "nothing chosen"; an exact name, if only one option
 * has it, counts as choosing it.
 */
export function Combobox({
  id,
  name,
  options,
  onType,
  looking = false,
  placeholder,
  listLabel = words.list,
  noMatches = words.noMatches,
  pickMessage = words.pick,
  ...described
}: ComboboxProps): ReactNode {
  const listId = `${useId()}-options`;
  const optionId = (index: number): string => `${listId}-${index}`;
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<ComboboxOption | null>(null);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  const exact = looking ? [] : options.filter((option) => option.label.toLowerCase() === text.trim().toLowerCase());
  const chosen = picked ?? (exact.length === 1 ? exact[0] : null);
  const shown = options.filter((option) => matches(option, text));
  const expanded = open && shown.length > 0;
  // By its value, since a search can put another option in its row.
  const active = shown.findIndex(({ value }) => value === highlighted);
  const highlight = (index: number): void => setHighlighted(shown[index].value);

  useEffect(() => {
    input.current?.setCustomValidity(text.trim() !== "" && !chosen ? pickMessage : "");
  }, [text, chosen, pickMessage]);

  useEffect(() => {
    if (expanded && active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [expanded, active, listId]);

  // Low in a sheet, the list opens past its edge: bring it into view.
  useEffect(() => {
    if (expanded) list.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);

  function choose(option: ComboboxOption): void {
    setPicked(option);
    setText(option.label);
    setOpen(false);
    setHighlighted(null);
  }

  function type(value: string): void {
    setText(value);
    onType?.(value);
    setOpen(true);
    setHighlighted(null);
    setPicked(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setOpen(true);
        if (!event.altKey && shown.length > 0) highlight(Math.min(active + 1, shown.length - 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        if (event.altKey) {
          setOpen(false);
          setHighlighted(null);
        } else if (shown.length > 0) {
          setOpen(true);
          highlight(active <= 0 ? shown.length - 1 : active - 1);
        }
        break;
      case "Enter":
        if (expanded && active >= 0) {
          event.preventDefault();
          choose(shown[active]);
        }
        break;
      case "Escape":
        if (expanded) {
          event.preventDefault();
          setOpen(false);
          setHighlighted(null);
        } else if (text !== "") {
          event.preventDefault();
          type("");
          setOpen(false);
        }
        break;
    }
  }

  return (
    <div className="relative">
      <input type="hidden" name={name} value={chosen?.value ?? ""} />
      <input
        ref={input}
        id={id}
        {...described}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        onChange={(event) => type(event.target.value)}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
          setHighlighted(null);
        }}
        className={controlClasses}
      />
      <ul
        ref={list}
        id={listId}
        role="listbox"
        aria-label={listLabel}
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border border-border-strong bg-surface py-1 shadow-lg"
      >
        {shown.map((option, index) => (
          <li
            key={option.value}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            // Keep focus in the box, so choosing doesn't blur it and close the list first.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(option)}
            className={cx(
              "flex min-h-11 cursor-pointer items-center px-3 text-base",
              index === active ? "bg-accent-muted text-fg" : "hover:bg-surface-muted",
            )}
          >
            <span>
              {option.label}
              {option.detail && <span className="text-fg-muted"> · {option.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-fg-muted empty:hidden" aria-live="polite">
        {open && text.trim() !== "" && shown.length === 0 ? noMatches : null}
      </p>
    </div>
  );
}
