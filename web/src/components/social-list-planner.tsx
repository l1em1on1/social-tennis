"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Accessibility, PointerSensor, StyleInjector, defaultPreset } from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { SheetDialog } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeFromSocialList, reorderSocialList } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { courtCount, describeCourtsFilled, notEnoughIn, placesOf, type SocialSingles } from "@/lib/social";

type Entry = components["schemas"]["SocialListEntry"];

/** The courts a week's places fill, and how many of its Ins play: the list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/**
 * What its managers see of a name, on one line (#343): "L3 · F · R1 · singles", or "Guest · R3", as shown; and the
 * same in words, "Level 3, Female, Rating 1, happy to play singles", as a screen reader hears it. Never an email.
 */
export function detailsOf(entry: Entry): { shown: string[]; said: string[] } {
  const shown: string[] = [];
  const said: string[] = [];
  const add = (seen: string, heard = seen) => {
    shown.push(seen);
    said.push(heard);
  };
  const { details } = entry;
  if (entry.guest) add("Guest");
  else if (details)
    add(
      details.level === null ? "No level" : `L${Number(details.level)}`,
      details.level === null ? "No level" : `Level ${Number(details.level)}`,
    );
  if (details?.gender) add(details.gender === "Female" ? "F" : "M", details.gender);
  if (details) add(`R${Number(details.rating)}`, `Rating ${Number(details.rating)}`);
  if (entry.happyToPlaySingles) add("singles", "happy to play singles");
  return { shown, said };
}

/** Nothing to subscribe to: the page's nonce is fixed for as long as the document is loaded. */
const noChange = () => () => {};

/**
 * The page's CSP nonce, as the document has it (#53): the one its first load was given, which Next's own scripts
 * carry. A nonce read on the server goes stale after a move to another page in the app, since the document, and its
 * policy, stay those of the first load. A script can still read a nonce the browser hides from the page's markup.
 */
const documentNonce = () => document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || undefined;

/**
 * Drag to sort (#343) is by pointer, from the handle: mouse, finger or pen (dndkit.com, "Sensors": a finger after a
 * short hold). Moving up and down, under ⋯, stays the keyboard's and screen reader's way, so the keyboard sensor and the
 * Accessibility plugin, which would make each handle a second, wordless tab stop, are left out.
 */
const SENSORS = [PointerSensor];

/**
 * One name on the list (#343): its place, a handle to drag it by, the name and its details on a line, and "waiting"
 * when it is; ⋯ shows up, down and "Take off" under it, as a disclosure, so focus stays in the list.
 */
function Row({
  entry,
  index,
  last,
  waiting,
  editable,
  open,
  onOpen,
  onMove,
  onTakeOff,
}: {
  entry: Entry;
  index: number;
  last: boolean;
  waiting: boolean;
  editable: boolean;
  open: boolean;
  onOpen: () => void;
  onMove: (direction: "up" | "down") => void;
  onTakeOff: () => void;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id: entry.id, index, disabled: !editable });
  const { shown, said } = detailsOf(entry);
  const panel = `list-actions-${entry.id}`;
  return (
    <li ref={ref} className={cx("py-1.5", isDragging && "rounded-md bg-surface shadow-card")}>
      <div className="flex items-center gap-1">
        <span className="w-6 shrink-0 text-right text-sm text-fg-muted tabular-nums">{index + 1}</span>
        {editable && (
          // For the pointer alone: up and down under ⋯ do the same by keyboard and screen reader.
          <span
            ref={handleRef}
            aria-hidden="true"
            data-drag-handle={entry.name}
            className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-fg-muted active:cursor-grabbing"
          >
            <Icon name="grip" />
          </span>
        )}
        <div className={cx("min-w-0 flex-1", !editable && "pl-2")}>
          <p className="font-semibold break-words">
            {entry.name} {entry.details?.genderUnset && <Badge tone="warning">Gender not set</Badge>}
          </p>
          {(shown.length > 0 || waiting) && (
            <p className="text-sm break-words text-fg-muted">
              <span aria-hidden="true">
                {shown.join(" · ")}
                {waiting && (
                  <>
                    {shown.length > 0 && " · "}
                    <span className="font-semibold text-fg">waiting</span>
                  </>
                )}
              </span>
              <span className="sr-only">{[...said, ...(waiting ? ["waiting"] : [])].join(", ")}</span>
            </p>
          )}
        </div>
        {editable && (
          <IconButton icon="more" label={`Move or take off ${entry.name}`} aria-expanded={open} aria-controls={panel} onClick={onOpen} />
        )}
      </div>
      {editable && (
        <div id={panel} hidden={!open} className="flex justify-end gap-1">
          <IconButton
            id={`move-up-${entry.id}`}
            icon="up"
            label={`Move ${entry.name} up`}
            disabled={index === 0}
            onClick={() => onMove("up")}
          />
          <IconButton
            id={`move-down-${entry.id}`}
            icon="down"
            label={`Move ${entry.name} down`}
            disabled={last}
            onClick={() => onMove("down")}
          />
          <IconButton
            icon="personMinus"
            word="Take off"
            className="w-16"
            tone="danger"
            label={`Take off ${entry.name}`}
            aria-haspopup="dialog"
            onClick={onTakeOff}
          />
        </div>
      )}
    </li>
  );
}

/**
 * A week's list, as its managers plan it (#15, ADR-0038; #343, the owner's M3): every name In, in order, slim, each
 * with its place, its details on one line and "waiting" when it is, then the Maybes on a line, never placed.
 *
 * Once the draw's made (#16), the draw says who plays: its places are held by the top of the list, as many as it has
 * (the API's follow step), so the line between playing and waiting is the draw's, not the courts' cut. Before one, it's
 * the courts' cut as the API makes it, worked out again only while its managers sort it (`placesOf`).
 *
 * While the week is open, and on the night until it ends (#120), its managers sort it two ways. By pointer, they drag a
 * name by its handle (`@dnd-kit/react`). By keyboard and screen reader, or a thumb that would rather not, ⋯ shows up
 * and down buttons under the name, as the League start sorts its ladder (#7): focus stays on the button, or its partner
 * at either end, and each move is announced. Either way a move shows at once and is saved at once, the whole order sent
 * (`reorderSocialList`); if the list changed meanwhile, the page reloads with it as it is and says so. With a draw, a
 * move across its line hands that place on in every round, which the list says before and as it happens. ⋯ also takes
 * anyone off, behind one sheet; each Maybe has its own button for it. On a week that's off, nobody plays or waits: the
 * list is in order, kept for its coming back (`off`).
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
  /** The week's courts and singles, as they are: the places follow them. */
  courts: number;
  singles: SocialSingles;
  /** The Ins, top first: `playing`, then `waiting`. */
  ins: Entry[];
  maybes: Entry[];
  /** The list's places as the API cut them, for the order as saved. */
  cut: Places;
  /** Once there's a draw (#16): its places, empty ones too (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; doublesCourts: number; singlesCourts: number } | null;
  /** Whether its managers can change it: a week open, or under way (#120). */
  editable: boolean;
  /** The week is under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** The week is off: its Ins in order, kept for its coming back, with nobody playing or waiting (#347 review). */
  off?: boolean;
}) {
  const saved = ins.map((entry) => entry.id);
  // Each move shows at once, until the page comes back with the order as saved (react.dev, "useOptimistic").
  const [order, setOrder] = useOptimistic(saved);
  const [saving, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  // Whose ⋯ is open: one at a time.
  const [opened, setOpened] = useState<string | null>(null);
  // The control to keep focus on once the list re-renders, and its partner for when it can't go further.
  const refocus = useRef<{ id: string; fallback: string } | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState<Entry | null>(null);
  const router = useRouter();
  // The styles dragging needs go in with the page's nonce (dndkit.com, "StyleInjector"), or its policy blocks them.
  const nonce = useSyncExternalStore(noChange, documentNonce, () => undefined);
  const plugins = useMemo(
    () => [...defaultPreset.plugins.filter((plugin) => plugin !== Accessibility), StyleInjector.configure({ nonce })],
    [nonce],
  );

  const byId = new Map(ins.map((entry) => [entry.id, entry]));
  // A name the page no longer has (taken off in another tab) drops out until the order saved comes back.
  const ordered = order.flatMap((id) => byId.get(id) ?? []);
  // Who plays in an order: the draw's places from the top, once there's a draw; before one, the courts' cut as the API
  // makes it, worked out again only while its managers sort it.
  const placesIn = (happyToPlaySingles: boolean[]): Places =>
    drawn
      ? { ...drawn, playing: Math.min(drawn.places, happyToPlaySingles.length) }
      : editable
        ? placesOf(singles, courts, happyToPlaySingles)
        : cut;
  const places = placesIn(ordered.map((entry) => entry.happyToPlaySingles));
  const empty = drawn ? Math.max(0, drawn.places - ordered.length) : 0;
  const playing = ordered.slice(0, places.playing);

  useEffect(() => {
    if (!refocus.current) return;
    const { id, fallback } = refocus.current;
    refocus.current = null;
    const control = document.getElementById(id) as HTMLButtonElement | null;
    (control && !control.disabled ? control : document.getElementById(fallback))?.focus();
  }, [order]);

  /**
   * Moves a name from one place to another, by a button or a drag, and says where it went: across the draw's line, who
   * takes whose place. A move hands on at most one place, since everyone between shifts by one.
   */
  function moveTo(from: number, to: number) {
    const next = ordered.map((entry) => entry.id);
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    const entry = ordered[from];
    const after = placesIn(next.map((other) => byId.get(other)?.happyToPlaySingles ?? false));
    const where = `${entry.name} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${to < after.playing ? "playing" : "waiting"}`;
    const before = new Set(ordered.slice(0, places.playing).map((other) => other.id));
    const now = new Set(next.slice(0, after.playing));
    const named = (other: string | undefined) => (other ? byId.get(other)?.name : undefined);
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

  function move(index: number, direction: "up" | "down") {
    const id = ordered[index].id;
    refocus.current = { id: `move-${direction}-${id}`, fallback: `move-${direction === "up" ? "down" : "up"}-${id}` };
    moveTo(index, direction === "up" ? index - 1 : index + 1);
  }

  function takeOff(entry: Entry) {
    // The sheet shows the chosen name before it opens, not the one before (react.dev, "flushSync").
    flushSync(() => setLeaving(entry));
    sheet.current?.showModal();
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {ordered.length === 0 ? (
          over ? (
            "Nobody's on the list."
          ) : (
            "Nobody's in yet."
          )
        ) : off ? (
          // A week that's off has nobody playing: the list is kept as it was, for its coming back (#347 review).
          <>
            <span className="font-semibold">{ordered.length} in</span>{" "}
            <span className="text-fg-muted">· it&apos;s off, so nobody plays</span>
          </>
        ) : playing.length === 0 ? (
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
      {drawn && editable && ordered.length > playing.length && (
        <p className="text-sm">
          The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round.
        </p>
      )}

      {ordered.length > 0 && (
        <DragDropProvider
          sensors={SENSORS}
          plugins={plugins}
          onDragEnd={(event) => {
            if (event.canceled) return;
            const { source } = event.operation;
            if (isSortable(source) && source.initialIndex !== source.index) moveTo(source.initialIndex, source.index);
          }}
        >
          <ol aria-label="On the list" aria-busy={saving || undefined} className="divide-y divide-border">
            {ordered.map((entry, index) => (
              <Row
                key={entry.id}
                entry={entry}
                index={index}
                last={index === ordered.length - 1}
                waiting={!off && index >= places.playing}
                editable={editable}
                open={opened === entry.id}
                onOpen={() => setOpened(opened === entry.id ? null : entry.id)}
                onMove={(direction) => move(index, direction)}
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

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {editable && (
        <SheetDialog dialogRef={sheet} title={leaving ? `Take ${leaving.name} off the list?` : "Take them off the list?"}>
          {leaving && (
            <>
              <p className="text-fg-muted">
                {/* Under way, replies are closed (#120): only its managers can put a Player back (#344 review). */}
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
