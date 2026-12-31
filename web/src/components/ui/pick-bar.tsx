import { pickWords as words } from "@/words/controls";
// For client components alone, which hand it their handlers: so not an entry of its own ("use client").
import { type KeyboardEvent, type ReactNode, type Ref, type RefObject, useEffect, useEffectEvent, useId, useRef, useState } from "react";

/** Sent when a bar shows, so any other lets go of its pick. */
const PICKED = "pick-bar:picked";

/**
 * Its words are only seen: the page's status line (`statusId`) says them aloud,
 * and Cancel is described by it. One at a time on a page: the draw's and the
 * list's sit side by side, and their bars would stack on one spot. A bar that
 * shows tells the others, which let go of their pick (`onOtherPick`), quietly.
 */
export function PickBar({
  statusId,
  cancelRef,
  onCancel,
  onOtherPick,
  children,
}: {
  statusId: string;
  cancelRef?: Ref<HTMLButtonElement>;
  onCancel: () => void;
  onOtherPick: () => void;
  children: ReactNode;
}): ReactNode {
  const self = useId();
  const otherPicked = useEffectEvent((event: Event) => {
    if ((event as CustomEvent<string>).detail !== self) onOtherPick();
  });
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(PICKED, { detail: self }));
    window.addEventListener(PICKED, otherPicked);
    return () => window.removeEventListener(PICKED, otherPicked);
  }, [self]);
  return (
    <>
      <div aria-hidden="true" className="h-16" />
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+0.5rem)] z-20 px-4 md:bottom-4">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 rounded-md border border-[#fff]/20 bg-[#0b1f3a] px-4 py-2 text-sm text-[#fff] shadow-card md:max-w-xl [&_:focus-visible]:outline-ball">
          <p aria-hidden="true">{children}</p>
          <button
            ref={cancelRef}
            type="button"
            aria-describedby={statusId}
            onClick={onCancel}
            className="min-h-11 shrink-0 rounded-md border border-[#fff]/60 px-3 font-semibold transition-colors hover:bg-[#fff]/10"
          >
            {words.cancel}
          </button>
        </div>
      </div>
    </>
  );
}

export interface TapPick<T> {
  picked: T | null;
  pick: (value: T) => void;
  /** Says nothing: something else was done, or picked, which says itself. */
  letGo: () => void;
  /** Unlike `letGo`, says so. */
  unpick: () => void;
  /** For an `onKeyDown`. */
  escape: (event: KeyboardEvent) => void;
  bar: { cancelRef: RefObject<HTMLButtonElement | null>; onCancel: () => void; onOtherPick: () => void };
}

/**
 * What a tap does is each caller's own, so they call `pick` and `letGo`. What
 * unpicks is the same everywhere, and here: the picked one tapped again,
 * Escape, and the bar's Cancel, which puts focus back on what was picked, since
 * the bar, and its button, go.
 */
export function usePick<T>({
  say,
  toggleOf,
}: {
  /** In the page's status line. */
  say: (words: string) => void;
  /** Null for one the page no longer has: as if nothing were picked. */
  toggleOf: (picked: T) => string | null;
}): TapPick<T> {
  const [held, setHeld] = useState<T | null>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const toggle = held === null ? null : toggleOf(held);
  const picked = toggle === null ? null : held;

  const letGo = (): void => setHeld(null);

  function unpick(): void {
    setHeld(null);
    say(words.nothing);
  }

  function cancel(): void {
    unpick();
    if (toggle) document.getElementById(toggle)?.focus();
  }

  function escape(event: KeyboardEvent): void {
    if (event.key !== "Escape" || picked === null) return;
    if (event.target === cancelButton.current) cancel();
    else unpick();
  }

  return {
    picked,
    pick: setHeld,
    letGo,
    unpick,
    escape,
    bar: { cancelRef: cancelButton, onCancel: cancel, onOtherPick: letGo },
  };
}
