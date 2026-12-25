// For client components alone, which hand it their handlers: so not an entry of its own ("use client").
import { type KeyboardEvent, type ReactNode, type Ref, type RefObject, useEffect, useEffectEvent, useId, useRef, useState } from "react";

/** Said on the window when a bar shows, with its id, so any other lets go. */
const PICKED = "pick-bar:picked";

/**
 * The bar pinned above the nav while a name is picked, in the draw or the list, waiting for a second tap: what the
 * second tap does, as seen, and Cancel. Its words are only seen: the page's status line (`statusId`) says them aloud,
 * and Cancel is described by it. Pinned above the nav on a phone, and to the foot of the screen from md, where the
 * nav is in the header, with room left under the last name so it never covers one to tap.
 *
 * One at a time on a page: the draw's and the list's sit side by side, and their bars would stack on one spot. A bar
 * that shows tells the others, which let go of their pick (`onOtherPick`), quietly: what was just picked says itself.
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
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

/** What `usePick` gives: what's picked, and what picks and unpicks it. */
export interface TapPick<T> {
  /** What's picked, or null. */
  picked: T | null;
  pick: (value: T) => void;
  /** Unpicks, saying nothing: something else was done, or picked, which says itself. */
  letGo: () => void;
  /** Unpicks, and says so. */
  unpick: () => void;
  /** Escape unpicks, for an `onKeyDown`. */
  escape: (event: KeyboardEvent) => void;
  /** For the `PickBar`. */
  bar: { cancelRef: RefObject<HTMLButtonElement | null>; onCancel: () => void; onOtherPick: () => void };
}

/**
 * A pick, waiting for a second tap: the one tap-to-pick the draw, the list and the starting ladder share. What a tap
 * does is each one's own, so they call `pick` and `letGo`; what unpicks is the same everywhere, and here: the picked
 * one tapped again (`unpick`), Escape anywhere in it (`escape`, on its `onKeyDown`), and the bar's Cancel (`bar`, for
 * `PickBar`), which puts focus back on what was picked, since the bar, and its button, go.
 */
export function usePick<T>({
  say,
  toggleOf,
}: {
  /** Says it in the page's status line. */
  say: (words: string) => void;
  /** The id of the toggle that shows a pick, or null for one the page no longer has: as if nothing were picked. */
  toggleOf: (picked: T) => string | null;
}): TapPick<T> {
  const [held, setHeld] = useState<T | null>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const toggle = held === null ? null : toggleOf(held);
  const picked = toggle === null ? null : held;

  /** Drops what's picked without a word, as when it has just been placed. */
  const letGo = (): void => setHeld(null);

  /** Drops what's picked, and says so. */
  function unpick(): void {
    setHeld(null);
    say("Nothing picked.");
  }

  /** The bar's Cancel: drops what's picked, and puts focus back on it, as the bar goes. */
  function cancel(): void {
    unpick();
    if (toggle) document.getElementById(toggle)?.focus();
  }

  /** Escape, with focus anywhere in the component, drops what's picked. From the bar's Cancel, it does as Cancel does. */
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
