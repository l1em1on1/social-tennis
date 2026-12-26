"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Badge } from "@/components/ui/badge";
import { DRAG_SENSORS, SortToggle, useDragSort } from "@/components/ui/drag-sort";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { PickBar, usePick } from "@/components/ui/pick-bar";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeFromSocialList, reorderSocialList } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { courtCount, describeCourtsFilled, notEnoughIn, placesOf, type SocialSingles } from "@/lib/social";

type Entry = components["schemas"]["SocialListEntry"];

/** The list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/**
 * "L3 · F · R1800 · here 1823 (14 games) · singles" as shown, and the same in
 * words for a screen reader. Never an email.
 */
function detailsOf(entry: Entry): { shown: string[]; said: string[] } {
  const shown: string[] = [];
  const said: string[] = [];
  const add = (seen: string, heard = seen): void => {
    shown.push(seen);
    said.push(heard);
  };
  const { details } = entry;
  if (entry.guest) add("Guest");
  else if (details)
    add(details.level === null ? "No level" : `L${details.level}`, details.level === null ? "No level" : `Level ${details.level}`);
  if (details?.gender) add(details.gender === "Female" ? "F" : "M", details.gender);
  if (details) add(`R${details.rating}`, `Rating ${details.rating}`);
  if (details && entry.socialRating !== null) {
    const games = `${details.socialGames} ${details.socialGames === 1 ? "game" : "games"}`;
    add(`here ${entry.socialRating} (${games})`, `Rating in this social ${entry.socialRating} from ${games}`);
  }
  if (entry.happyToPlaySingles) add("singles", "happy to play singles");
  return { shown, said };
}

const toggleId = (entryId: string): string => `list-${entryId}`;

/**
 * All but Take off is one toggle, to drag or to tap. Heard as the name first,
 * then its place, so a speech command that says the name finds it.
 */
function Row({
  entry,
  index,
  waiting,
  editable,
  picked,
  onTap,
  onTakeOff,
}: {
  entry: Entry;
  index: number;
  waiting: boolean;
  editable: boolean;
  picked: boolean;
  onTap: () => void;
  onTakeOff: () => void;
}): ReactNode {
  const { ref, handleRef, isDragging } = useSortable({ id: entry.id, index, disabled: !editable });
  const { shown, said } = detailsOf(entry);
  const content = (
    <>
      <span aria-hidden="true" className="w-6 shrink-0 text-right text-sm text-fg-muted tabular-nums group-aria-pressed:text-ball-fg">
        {index + 1}
      </span>
      {editable && <Icon name="grip" className="size-4 text-fg-muted group-aria-pressed:text-ball-fg" />}
      <span className="min-w-0 flex-1 pl-1">
        <span className="block font-semibold break-words">
          {/* Heard in one piece: a name and a hidden ", place 3" beside it would be heard with a gap between. */}
          <span aria-hidden="true">{entry.name}</span>
          <span className="sr-only">
            {entry.name}, place {index + 1}
          </span>{" "}
          {entry.details?.genderUnset && <Badge tone="warning">Gender not set</Badge>}
        </span>
        {(shown.length > 0 || waiting) && (
          <span className="block text-sm break-words text-fg-muted group-aria-pressed:text-ball-fg">
            <span aria-hidden="true">
              {shown.join(" · ")}
              {waiting && (
                <>
                  {shown.length > 0 && " · "}
                  <span className="font-semibold text-fg group-aria-pressed:text-ball-fg">waiting</span>
                </>
              )}
            </span>
            <span className="sr-only">{[...said, ...(waiting ? ["waiting"] : [])].join(", ")}</span>
          </span>
        )}
      </span>
    </>
  );
  return (
    <li ref={ref} className={cx("flex items-center gap-1 py-1", isDragging && "rounded-md bg-surface shadow-card")}>
      {editable ? (
        <>
          <SortToggle id={toggleId(entry.id)} handleRef={handleRef} picked={picked} onTap={onTap}>
            {content}
          </SortToggle>
          <IconButton icon="personMinus" tone="danger" label={`Take off ${entry.name}`} aria-haspopup="dialog" onClick={onTakeOff} />
        </>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1 py-1">{content}</div>
      )}
    </li>
  );
}

/**
 * Once the draw's made, the draw says who plays: those with a place in it are
 * the top of the list (the API's follow step), so the line between playing and
 * waiting is the draw's, not the courts' cut. An empty place is filled on the
 * draw (`SocialDraw`), not here. A move shows at once and is saved at once, the
 * whole order sent; if the list changed meanwhile, the page reloads with it as
 * it is and says so. With a draw, a move across its line hands that place on in
 * every round.
 */
export function SocialListPlanner({
  socialId,
  date,
  courts,
  singles,
  ins,
  maybes,
  cut,
  drawn = null,
  editable,
  over = false,
  off = false,
}: {
  socialId: string;
  date: string;
  courts: number;
  singles: SocialSingles;
  /** Top first: `playing`, then `waiting`. */
  ins: Entry[];
  maybes: Entry[];
  /** As the API cut them, for a list its managers can't change. */
  cut: Places;
  /** Once there's a draw: its places and how many are empty (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; empty: number; doublesCourts: number; singlesCourts: number } | null;
  editable: boolean;
  /** Under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** Its Ins are kept for its coming back, with nobody playing or waiting. */
  off?: boolean;
}): ReactNode {
  const saved = ins.map((entry) => entry.id);
  // Each move shows at once, until the page comes back with the order as saved (react.dev, "useOptimistic").
  const [order, setOrder] = useOptimistic(saved);
  const [saving, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  // The name to keep focus on once the list re-renders: one moved by a tap.
  const refocus = useRef<string | null>(null);
  const drag = useDragSort();
  const statusId = `list-status-${date}`;
  const { dialogRef: sheet, chosen: leaving, open: takeOff } = useSheetFor<Entry>();
  const router = useRouter();

  const byId = new Map(ins.map((entry) => [entry.id, entry]));
  // A name the page no longer has (taken off in another tab) drops out until the order saved comes back.
  const ordered = order.flatMap((id) => byId.get(id) ?? []);
  // Who plays in an order: the draw's places from the top, once there's a draw; before one, the courts' cut as the API
  // makes it, worked out again whenever its managers can sort it.
  const placesIn = (happyToPlaySingles: boolean[]): Places =>
    drawn ? { ...drawn, playing: drawn.places - drawn.empty } : editable ? placesOf(singles, courts, happyToPlaySingles) : cut;
  const places = placesIn(ordered.map((entry) => entry.happyToPlaySingles));
  const empty = drawn?.empty ?? 0;
  const playing = ordered.slice(0, places.playing);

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

  /**
   * A move hands on at most one place, since everyone between shifts by one.
   */
  function moveTo(from: number, to: number): void {
    const next = ordered.map((entry) => entry.id);
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    const entry = ordered[from];
    const after = placesIn(next.map((other) => byId.get(other)?.happyToPlaySingles ?? false));
    const where = `${entry.name} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${to < after.playing ? "playing" : "waiting"}`;
    const before = new Set(ordered.slice(0, places.playing).map((other) => other.id));
    const now = new Set(next.slice(0, after.playing));
    const named = (other: string | undefined): string | undefined => (other ? byId.get(other)?.name : undefined);
    const gone = named([...before].find((other) => other !== id && !now.has(other)));
    const come = named([...now].find((other) => other !== id && !before.has(other)));
    setAnnouncement(
      drawn && before.has(id) && !now.has(id) && come
        ? `${where}. ${come} takes their place in the draw.`
        : drawn && !before.has(id) && now.has(id) && gone
          ? `${where}, and takes ${gone}'s place in the draw.`
          : `${where}.`,
    );
    startTransition(async () => {
      setOrder(next);
      // A message from before (a refusal, a name added) no longer says how the list stands once a move is saved: the
      // page drops it, where it is, keeping focus and the scroll (Next.js docs, `router.replace`).
      if ((await reorderSocialList(socialId, date, next)) === "saved" && window.location.search) {
        router.replace(window.location.pathname, { scroll: false });
      }
    });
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

  return (
    // Escape unpicks, wherever focus is in the list, the pinned bar's Cancel too.
    <div className="flex flex-col gap-3" onKeyDown={editable ? pick.escape : undefined}>
      <p className="text-sm">
        {ordered.length === 0 ? (
          over ? (
            "Nobody's on the list."
          ) : (
            "Nobody's in yet."
          )
        ) : off ? (
          // A week that's off has nobody playing: the list is kept as it was, for its coming back.
          <>
            <span className="font-semibold">{ordered.length} in</span>{" "}
            <span className="text-fg-muted">· it&apos;s off, so nobody plays</span>
          </>
        ) : playing.length === 0 && !drawn ? (
          notEnoughIn(singles, over)
        ) : (
          <>
            <span className="font-semibold">{playing.length} playing</span>{" "}
            <span className="text-fg-muted">
              {drawn
                ? `· in the draw, on ${describeCourtsFilled(places)}${empty > 0 ? `, ${empty === 1 ? "a place" : `${empty} places`} empty` : ""}`
                : `· ${describeCourtsFilled(places)}, of ${courtCount(courts)}`}
            </span>
          </>
        )}
      </p>
      {drawn && editable && playing.length > 0 && ordered.length > playing.length && (
        <p className="text-sm">
          The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round.
        </p>
      )}

      {ordered.length > 0 && (
        <DragDropProvider
          sensors={DRAG_SENSORS}
          plugins={drag.plugins}
          onDragStart={drag.start}
          // A finger held still for the drag's 250ms, then lifted, is a tap: it picks the name or moves the one
          // picked there. A drag that moves someone lets a pick go; one given up, its name put back where it started,
          // does nothing, and a pick stays.
          onDragEnd={(event) =>
            drag.drop(event, (slowTap) => {
              if (event.canceled) return;
              const { source } = event.operation;
              if (!isSortable(source)) return;
              if (source.initialIndex !== source.index) {
                pick.letGo();
                moveTo(source.initialIndex, source.index);
              } else if (slowTap) {
                tap(source.index);
              }
            })
          }
        >
          {drag.followPointer}
          <ol aria-label="On the list" aria-busy={saving || undefined} className="divide-y divide-border">
            {ordered.map((entry, index) => (
              <Row
                key={entry.id}
                entry={entry}
                index={index}
                waiting={!off && index >= places.playing}
                editable={editable}
                picked={index === pickedAt}
                onTap={() => !drag.dragging() && tap(index)}
                onTakeOff={() => takeOff(entry)}
              />
            ))}
          </ol>
        </DragDropProvider>
      )}

      {maybes.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 text-sm">
          {/* Heard as the list's name, "Maybes", with how many. */}
          <span aria-hidden="true" className="text-fg-muted">
            {maybes.length === 1 ? "Maybe:" : "Maybes:"}
          </span>
          <ul aria-label="Maybes" className="flex flex-wrap items-center gap-x-2">
            {maybes.map((entry, index) => (
              <li key={entry.id} className="flex min-h-11 items-center">
                <span className="break-words">
                  {entry.name}
                  {entry.guest && " (guest)"}
                  {!editable && index < maybes.length - 1 && ","}
                </span>
                {editable && (
                  <IconButton
                    icon="personMinus"
                    tone="danger"
                    label={`Take off ${entry.name}`}
                    aria-haspopup="dialog"
                    onClick={() => takeOff(entry)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p id={statusId} role="status" className="sr-only">
        {announcement}
      </p>
      {editable && pickedAt >= 0 && (
        <PickBar statusId={statusId} {...pick.bar}>
          {announcement}
        </PickBar>
      )}

      {editable && (
        <SheetDialog dialogRef={sheet} title={leaving ? `Take ${leaving.name} off the list?` : "Take them off the list?"}>
          {leaving && (
            <>
              <p className="text-fg-muted">
                {leaving.guest
                  ? `${leaving.name} comes off this week's list.`
                  : over
                    ? `${leaving.name} comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.`
                    : `${leaving.name} comes off this week's list, with no reply. They can reply again, and go to the end.`}
              </p>
              <form action={removeFromSocialList}>
                <input type="hidden" name="socialId" value={socialId} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="entryId" value={leaving.id} />
                <input type="hidden" name="name" value={leaving.name} />
                <SubmitButton variant="danger" fullWidth pendingLabel="Taking off…">
                  Take off the list
                </SubmitButton>
              </form>
            </>
          )}
        </SheetDialog>
      )}
    </div>
  );
}
