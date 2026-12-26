// For `SocialListPlanner` alone, so not an entry of its own ("use client").
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DragEndEvent } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { toggleId } from "@/components/social-list-row";
import { type DragSort, moved, useDragSort } from "@/components/ui/drag-sort";
import { type TapPick, usePick } from "@/components/ui/pick-bar";
import { reorderSocialList } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";

type Entry = components["schemas"]["SocialListEntry"];

export interface SocialListOrder {
  /** Top first. */
  ordered: Entry[];
  saving: boolean;
  /** For the page's status line. */
  announcement: string;
  /** From 0, or -1. */
  pickedAt: number;
  drag: DragSort;
  escape: TapPick<string>["escape"];
  pickBar: TapPick<string>["bar"];
  tap: (index: number) => void;
  drop: (event: DragEndEvent) => void;
}

/**
 * With a draw, a move across its line hands that place on: at most one, since
 * everyone between shifts by one.
 */
function describeMove({
  entry,
  from,
  to,
  before,
  after,
  drawn,
}: {
  entry: Entry;
  from: number;
  to: number;
  /** Who played before the move. */
  before: Entry[];
  /** Who plays now. */
  after: Entry[];
  drawn: boolean;
}): string {
  const played = before.includes(entry);
  const plays = after.includes(entry);
  const where = `${entry.name} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${plays ? "playing" : "waiting"}`;
  const gone = before.find((other) => other !== entry && !after.includes(other));
  const come = after.find((other) => other !== entry && !before.includes(other));
  if (drawn && played && !plays && come) return `${where}. ${come.name} takes their place in the draw.`;
  if (drawn && !played && plays && gone) return `${where}, and takes ${gone.name}'s place in the draw.`;
  return `${where}.`;
}

/**
 * A move shows at once and is saved at once, the whole order sent; if the list
 * changed meanwhile, the page reloads with it as it is and says so.
 */
export function useSocialListOrder({
  socialId,
  date,
  ins,
  playingIn,
  drawn,
}: {
  socialId: string;
  date: string;
  ins: Entry[];
  /** How many play, from the top, in an order. */
  playingIn: (order: Entry[]) => number;
  drawn: boolean;
}): SocialListOrder {
  const saved = ins.map((entry) => entry.id);
  // Each move shows at once, until the page comes back with the order as saved (react.dev, "useOptimistic").
  const [order, setOrder] = useOptimistic(saved);
  const [saving, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  // The name to keep focus on once the list re-renders: one moved by a tap.
  const refocus = useRef<string | null>(null);
  const drag = useDragSort();
  const router = useRouter();

  const byId = new Map(ins.map((entry) => [entry.id, entry]));
  // A name the page no longer has (taken off in another tab) drops out until the order saved comes back.
  const ordered = order.flatMap((id) => byId.get(id) ?? []);

  // The name tapped first, by its entry, waiting for where it goes. One the page no longer has can't be moved: as if
  // nothing were picked.
  const pick = usePick<string>({
    say: setAnnouncement,
    toggleOf: (entryId) => (ordered.some((entry) => entry.id === entryId) ? toggleId(entryId) : null),
  });
  const pickedAt = ordered.findIndex((entry) => entry.id === pick.picked);

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    document.getElementById(id)?.focus();
  }, [order]);

  function save(next: string[]): void {
    startTransition(async () => {
      setOrder(next);
      // A message from before (a refusal, a name added) no longer says how the list stands once a move is saved: the
      // page drops it, where it is, keeping focus and the scroll (Next.js docs, `router.replace`).
      if ((await reorderSocialList(socialId, date, next)) === "saved" && window.location.search) {
        router.replace(window.location.pathname, { scroll: false });
      }
    });
  }

  function moveTo(from: number, to: number): void {
    const next = moved(ordered, from, to);
    const before = ordered.slice(0, playingIn(ordered));
    const after = next.slice(0, playingIn(next));
    setAnnouncement(describeMove({ entry: ordered[from], from, to, before, after, drawn }));
    save(next.map((entry) => entry.id));
  }

  /**
   * Focus follows the name moved, which React may have moved out from under it.
   */
  function tap(index: number): void {
    const entry = ordered[index];
    if (pickedAt === index) {
      pick.unpick();
    } else if (pickedAt >= 0) {
      pick.letGo();
      refocus.current = toggleId(ordered[pickedAt].id);
      moveTo(pickedAt, index);
    } else {
      pick.pick(entry.id);
      setAnnouncement(`${entry.name} picked, at place ${index + 1}. Now tap where they go.`);
    }
  }

  /**
   * A finger held still for the drag's 250ms, then lifted, is a tap: it picks
   * the name or moves the one picked there. A drag that moves someone lets a
   * pick go; one given up, its name put back where it started, does nothing,
   * and a pick stays.
   */
  function drop(event: DragEndEvent): void {
    drag.drop(event, (slowTap) => {
      const { source } = event.operation;
      if (event.canceled || !isSortable(source)) return;
      if (source.initialIndex !== source.index) {
        pick.letGo();
        moveTo(source.initialIndex, source.index);
      } else if (slowTap) {
        tap(source.index);
      }
    });
  }

  return { ordered, saving, announcement, pickedAt, drag, escape: pick.escape, pickBar: pick.bar, tap, drop };
}
