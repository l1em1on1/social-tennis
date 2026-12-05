// For client components alone, which hand it their handlers: so not an entry of its own ("use client").
import { type ReactNode, type Ref, useMemo, useRef, useSyncExternalStore } from "react";
import { Accessibility, Feedback, PointerActivationConstraints, PointerSensor, StyleInjector, defaultPreset } from "@dnd-kit/dom";
import type { DragDropManager, DragEndEvent, DragMoveEvent } from "@dnd-kit/react";

/**
 * Drag to sort (#343) is by pointer, by a whole row (the owner's review of #347: a handle was too small to find). A
 * mouse drags once it's moved 5px, so a click still taps; a finger after a 250ms hold, so a swipe still scrolls the
 * page, the drag then stopping it (dndkit.com, "Pointer sensor"). A row's own buttons never start one: dnd kit leaves
 * alone a press on a control that isn't the handle. Tapping a row, then where it goes, is the keyboard's and screen
 * reader's way, and a thumb's that would rather not hold, so the keyboard sensor and the Accessibility plugin, whose
 * words would be about dragging, are left out.
 */
export const DRAG_SENSORS = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === "touch"
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
        : [new PointerActivationConstraints.Distance({ value: 5 })],
  }),
];

/**
 * How far a drag's pointer may go, at most, and still be a slow tap: a finger held still moves under the hold's 5px
 * before the drag starts, and a little after. A drag that went further and came back was given up.
 */
const SLOW_TAP = 10;

/** Nothing to subscribe to: the page's nonce is fixed for as long as the document is loaded. */
const noChange = () => () => {};

/**
 * The page's CSP nonce, as the document has it (#53): the one its first load was given, which Next's own scripts
 * carry. A nonce read on the server goes stale after a move to another page in the app, since the document, and its
 * policy, stay those of the first load. A script can still read a nonce the browser hides from the page's markup.
 */
const documentNonce = () => document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || undefined;

/**
 * A list sorted by drag and by tap (the owner's reviews of #347 and #349): the plugins its `DragDropProvider` takes, and
 * the drag's pointer followed, so a drag that ends where it started is told apart. A finger held past the drag's 250ms,
 * then lifted, is a slow tap, to pick the row or move the one picked there; a drag taken away and brought back is given
 * up, and does nothing.
 *
 * `remountsOnDrop`: the list puts its rows back new on each drop, so the row dnd kit would glide into place is gone.
 * Its drop animation is then never seen, and until it ends dnd kit starts no other drag: a finger on the next row
 * within 250ms of a drop did nothing (#358's e2e). So it's turned off (dndkit.com, "Feedback": `dropAnimation: null`).
 */
export function useDragSort({ remountsOnDrop = false }: { remountsOnDrop?: boolean } = {}) {
  // The styles dragging needs go in with the page's nonce (dndkit.com, "StyleInjector"), or its policy blocks them.
  const nonce = useSyncExternalStore(noChange, documentNonce, () => undefined);
  const plugins = useMemo(
    () => [
      ...defaultPreset.plugins.filter((plugin) => plugin !== Accessibility),
      StyleInjector.configure({ nonce }),
      ...(remountsOnDrop ? [Feedback.configure({ dropAnimation: null })] : []),
    ],
    [nonce, remountsOnDrop],
  );
  // A drag under way, or just dropped, so a click its pointerup may also send isn't taken for a tap.
  const dragging = useRef(false);
  // Drags so far: a drop's settling lets go only if no other drag has started since.
  const drags = useRef(0);
  // How far the drag under way has taken its pointer from where it started, at most.
  const travel = useRef(0);
  return {
    plugins,
    /** For `onDragStart`. */
    start() {
      drags.current += 1;
      dragging.current = true;
      travel.current = 0;
    },
    /**
     * For `onDragMove`: how far the pointer has got, read from the live drag. The event's snapshot copies only fields,
     * leaving out the position's getters (`initial`, `current`), and the live position takes this move only after the
     * handler runs, so `event.to` is the newest point.
     */
    move(event: DragMoveEvent, manager: DragDropManager) {
      const { position } = manager.dragOperation;
      const to = event.to ?? position.current;
      travel.current = Math.max(travel.current, Math.hypot(to.x - position.initial.x, to.y - position.initial.y));
    },
    /** For `onDragEnd`: whether the pointer stayed within a tap's reach, so a drop where it started is a slow tap. */
    end(event: DragEndEvent) {
      const slowTap = travel.current < SLOW_TAP;
      const drag = drags.current;
      const settle = () => {
        window.removeEventListener("click", afterClick, true);
        if (drags.current === drag) dragging.current = false;
      };
      const afterClick = () => setTimeout(settle);
      // Only a touch held still, then lifted, sends a click: a mouse drag's is stopped by dnd kit before the page sees
      // it, and a touch that moved sends none. That click comes before the drop, or some 20ms after it, when a timeout
      // of 0 has long run (#349 review). So after a slow touch the drag lasts until the next click's handlers have run,
      // or 300ms if none comes; after any other, until a timeout of 0, as a click then is a real one.
      const { activatorEvent } = event.operation;
      const touch = activatorEvent instanceof PointerEvent && activatorEvent.pointerType === "touch";
      if (slowTap && touch) {
        window.addEventListener("click", afterClick, true);
        setTimeout(settle, 300);
      } else {
        setTimeout(settle);
      }
      return slowTap;
    },
    /** Whether a click is a drag's own, sent as it's dropped, and not a tap. */
    dragging: () => dragging.current,
  };
}

/**
 * A row to drag or to tap (the owner's review of #347): one toggle, in the ball's yellow while it's picked, its
 * contents styled by its state (`group-aria-pressed:`). Its row's other buttons sit beside it.
 */
export function SortToggle({
  id,
  handleRef,
  picked,
  onTap,
  children,
}: {
  id: string;
  handleRef: Ref<HTMLButtonElement>;
  picked: boolean;
  onTap: () => void;
  children: ReactNode;
}) {
  return (
    <button
      ref={handleRef}
      type="button"
      id={id}
      aria-pressed={picked}
      onClick={onTap}
      className="group flex min-h-11 min-w-0 flex-1 cursor-grab items-center gap-1 rounded-md py-1 pr-1 text-left transition-colors select-none hover:bg-surface-muted active:cursor-grabbing aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover"
    >
      {children}
    </button>
  );
}
