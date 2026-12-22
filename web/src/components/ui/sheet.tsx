"use client";

import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useScripted } from "@/components/use-scripted";
import { flushSync } from "react-dom";
import { cx } from "@/lib/cx";
import { buttonClasses, type ButtonVariant } from "./button";
import { IconButtonContent, iconButtonClasses, type IconButtonTone } from "./icon-button";
import type { IconName } from "./icons";

type SheetProps = {
  title: string;
  triggerClassName?: string;
  children: ReactNode;
} & (
  | {
      /** Content of the button that opens the sheet. */
      trigger: ReactNode;
      triggerVariant?: ButtonVariant;
      /**
       * The button's name, where its words alone don't say which of several it is: "Score, round 2, Astro 3" for a
       * button that shows "Score". It starts with the words shown (WCAG 2.5.3).
       */
      triggerLabel?: string;
      triggerIcon?: never;
    }
  | {
      /** An icon button opens it instead, named by `trigger`: "Remove Anna Smith". */
      triggerIcon: IconName;
      trigger: string;
      /** A word under the icon; `trigger` starts with it. */
      triggerWord?: string;
      triggerTone?: IconButtonTone;
    }
);

function SheetDetails({
  trigger,
  children,
  open,
  label,
  classes,
}: {
  label?: string;
  classes?: string;
  trigger: ReactNode;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className="min-w-0 open:fixed open:inset-x-2 open:top-4 open:z-50 open:max-h-[90dvh] open:overflow-auto open:rounded-md open:border open:border-border open:bg-surface open:p-4 open:text-fg open:shadow-card"
    >
      <summary
        aria-label={label}
        title={label}
        className={cx("cursor-pointer list-none [&::-webkit-details-marker]:hidden", classes ?? "min-h-11 p-2 font-semibold wrap-anywhere")}
      >
        {trigger}
      </summary>
      <div className="flex flex-col gap-4 pt-3">{children}</div>
    </details>
  );
}

/** Long lists link to one selected form, keeping the other rows as small as their enhanced buttons. */
export function SheetLink({
  id,
  edit,
  view,
  icon,
  label,
  tone,
  children,
}: {
  id: string;
  edit?: string;
  view?: string;
  icon: IconName;
  label: string;
  tone?: IconButtonTone;
  children: ReactNode;
}) {
  if (edit === id)
    return (
      <SheetDetails open trigger={label}>
        {children}
      </SheetDetails>
    );
  const params = new URLSearchParams(view);
  params.set("edit", id);
  return (
    <a aria-label={label} title={label} className={iconButtonClasses(tone, false)} href={`?${params}`}>
      <IconButtonContent icon={icon} />
    </a>
  );
}

/**
 * Bottom sheet on phones, centred dialog on wider screens. Built on the native
 * `<dialog>` + `showModal()`: the browser supplies the focus trap, Escape to
 * close, inert background, and top-layer stacking — the parts ADR-0014 says
 * are hard to get right by hand.
 */
export function Sheet(props: SheetProps) {
  const { title, trigger, triggerClassName, children } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const open = () => ref.current?.showModal();
  const label = props.triggerIcon ? props.trigger : props.triggerLabel;
  const classes = cx(
    props.triggerIcon
      ? iconButtonClasses(props.triggerTone, Boolean(props.triggerWord))
      : buttonClasses(props.triggerVariant ?? "secondary"),
    triggerClassName,
  );
  const content = props.triggerIcon ? <IconButtonContent icon={props.triggerIcon} word={props.triggerWord} /> : trigger;
  if (!useScripted())
    return (
      <SheetDetails label={label} classes={classes} trigger={content}>
        <h2 className="font-semibold">{title}</h2>
        {children}
      </SheetDetails>
    );

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        title={props.triggerIcon ? props.trigger : undefined}
        className={classes}
        onClick={open}
      >
        {content}
      </button>
      <SheetDialog dialogRef={ref} title={title}>
        {children}
      </SheetDialog>
    </>
  );
}

/**
 * One sheet that many buttons open, each with its own value: a page of rows has one dialog, not one a row, which
 * makes a long page heavy enough to slow under load. Pass `dialogRef` to a `SheetDialog`, and show `chosen` in it.
 */
export function useSheetFor<T>() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<T | null>(null);
  const open = (value: T) => {
    // The sheet shows the value chosen before it opens, not the one before (react.dev, "flushSync").
    flushSync(() => setChosen(value));
    dialogRef.current?.showModal();
  };
  return { dialogRef, chosen, open };
}

/**
 * The sheet itself, without its button: for a component that opens one sheet
 * from many places (`useSheetFor`), with `showModal()` on `dialogRef`.
 */
export function SheetDialog({
  dialogRef: ref,
  title,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Clicking the backdrop (the dialog element itself, outside its panel) closes it.
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      // A choice made inside the sheet (any form submitting, e.g. to a server
      // action) is the end of the interaction: close, and let the page update.
      onSubmit={() => ref.current?.close()}
      className={cx(
        "m-0 mt-auto w-full max-w-none rounded-t-xl border-0 border-t-8 border-court bg-surface p-0 text-fg",
        "sm:m-auto sm:max-w-md sm:rounded-md",
        "backdrop:bg-fg/40",
      )}
    >
      <div className="flex flex-col gap-4 p-5 pb-8">
        <header className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-display text-2xl leading-tight font-extrabold">
            {title}
          </h2>
          <form method="dialog">
            <button type="submit" className={buttonClasses("ghost")} aria-label="Close">
              <span aria-hidden="true" className="text-xl leading-none">
                ×
              </span>
            </button>
          </form>
        </header>
        {children}
      </div>
    </dialog>
  );
}
