"use client";

import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Accessibility, PointerActivationConstraints, PointerSensor, StyleInjector, defaultPreset } from "@dnd-kit/dom";
import { type DragDropManager, DragDropProvider, type DragEndEvent, type DragMoveEvent, useDragDropMonitor } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { PickBar } from "@/components/ui/pick-bar";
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
 * Drag to sort (#343) is by pointer, by the whole name (the owner's review of #347: a handle was too small to find). A
 * mouse drags once it's moved 5px, so a click still picks; a finger after a 250ms hold, so a swipe still scrolls the
 * page, the drag then stopping it (dndkit.com, "Pointer sensor"). A name's Take off button never starts one: dnd kit
 * leaves alone a press on a control that isn't the handle. Tapping a name, then where it goes, is the keyboard's and
 * screen reader's way, and a thumb's that would rather not hold, so the keyboard sensor and the Accessibility plugin,
 * whose words would be about dragging, are left out.
 */
const SENSORS = [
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

/** A name's toggle, by its entry: the list's ids are by it. */
const toggleId = (entryId: string) => `list-${entryId}`;

/**
 * How far a drag's pointer has got from where it started, at most, so a drag dropped where it started is told apart
 * (#349 review). Read from the live drag: the event's snapshot copies only fields, leaving out the position's getters
 * (`initial`, `current`), and the live position takes this move only after the handler runs, so `event.to` is the newest
 * point. Followed through the monitor (dndkit.com, "useDragDropMonitor"), not the provider's `onDragMove`, which dnd kit
 * runs in a transition and whose render the list's sorting waits for: while a save is still going, React holds that
 * render back, and the names stopped moving under the pointer.
 */
function FollowPointer({ travelRef }: { travelRef: RefObject<number> }) {
  const handlers = useMemo(
    () => ({
      onDragMove(event: DragMoveEvent, manager: DragDropManager) {
        const { position } = manager.dragOperation;
        const to = event.to ?? position.current;
        travelRef.current = Math.max(travelRef.current, Math.hypot(to.x - position.initial.x, to.y - position.initial.y));
      },
    }),
    [travelRef],
  );
  useDragDropMonitor(handlers);
  return null;
}

/**
 * One name on the list (#343; the owner's review of #347): its place, the name and its details on a line, and
 * "waiting" when it is. While its managers can sort it, all of that is one toggle, to drag or to tap, in the ball's
 * yellow while it's picked, with a grip to say it moves; Take off is its own button beside it. Heard as the name first,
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
}) {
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
          <button
            ref={handleRef}
            type="button"
            id={toggleId(entry.id)}
            aria-pressed={picked}
            onClick={onTap}
            className="group flex min-h-11 min-w-0 flex-1 cursor-grab items-center gap-1 rounded-md py-1 pr-1 text-left transition-colors select-none hover:bg-surface-muted active:cursor-grabbing aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover"
          >
            {content}
          </button>
          <IconButton icon="personMinus" tone="danger" label={`Take off ${entry.name}`} aria-haspopup="dialog" onClick={onTakeOff} />
        </>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1 py-1">{content}</div>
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
 * While the week is open, and on the night until it ends (#120), its managers sort it two ways (the owner's review of
 * #347). They drag a name (`@dnd-kit/react`), or tap it, then tap where it goes, as the draw swaps two names: a
 * name is a toggle, so tapping works by keyboard and screen reader as by thumb. While one is picked, a bar pinned above
 * the nav says so, with Cancel (`PickBar`); a second tap on it, or Escape, unpicks it. Either way a move shows at once
 * and is saved at once, the whole order sent (`reorderSocialList`), focus following the name moved; if the list changed
 * meanwhile, the page reloads with it as it is and says so. Each step is announced. With a draw, a move across its line
 * hands that place on in every round, which the list says before and as it happens. Each name has its own Take off,
 * the Maybes too, behind one sheet. On a week that's off, nobody plays or waits: the list is in order, kept for its
 * coming back (`off`).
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
  // The name tapped first, by its entry, waiting for where it goes.
  const [picked, setPicked] = useState<string | null>(null);
  // The name to keep focus on once the list re-renders: one moved by a tap.
  const refocus = useRef<string | null>(null);
  // A drag under way, or just dropped, so a click its pointerup may also send isn't taken for a second tap.
  const dragging = useRef(false);
  // Drags so far: a drop's settling lets go only if no other drag has started since.
  const drags = useRef(0);
  // How far the drag under way has taken its pointer from where it started, at most.
  const travel = useRef(0);
  const cancelButton = useRef<HTMLButtonElement>(null);
  // Drops so far: each is rendered at once (see `onDragEnd`).
  const [, setDrops] = useState(0);
  const statusId = `list-status-${date}`;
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

  // A name the page no longer has can't be moved: as if nothing were picked.
  const pickedAt = ordered.findIndex((entry) => entry.id === picked);

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    document.getElementById(id)?.focus();
  }, [order]);

  /**
   * Moves a name from one place to another, by a tap or a drag, and says where it went: across the draw's line, who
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

  function unpick() {
    setPicked(null);
    setAnnouncement("Nothing picked.");
  }

  /**
   * A tap on a name: picks it, or, with one picked, moves that one to the place tapped, everyone between shifting by
   * one; the picked one again unpicks it. Focus follows the name moved, which React may have moved out from under it.
   */
  function tap(index: number) {
    const entry = ordered[index];
    if (pickedAt === index) {
      unpick();
    } else if (pickedAt >= 0) {
      setPicked(null);
      refocus.current = toggleId(ordered[pickedAt].id);
      moveTo(pickedAt, index);
    } else {
      setPicked(entry.id);
      setAnnouncement(`${entry.name} picked, at place ${index + 1}. Now tap where they go.`);
    }
  }

  /** The bar's Cancel: unpicks, and puts focus back on the name that was picked, since the bar, and its button, go. */
  function cancel() {
    const id = pickedAt >= 0 ? toggleId(ordered[pickedAt].id) : null;
    unpick();
    if (id) document.getElementById(id)?.focus();
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || pickedAt < 0) return;
    if (event.target === cancelButton.current) cancel();
    else unpick();
  }

  /**
   * A drop (see the provider's `onDragEnd`). A finger held still for the drag's 250ms, then lifted, is a tap: it picks
   * the name or moves the one picked there (#349 review). A drag that moves someone lets a pick go; one given up, its
   * name put back where it started, does nothing, and a pick stays.
   */
  function onDrop(event: DragEndEvent) {
    const slowTap = travel.current < SLOW_TAP;
    const drag = drags.current;
    const settle = () => {
      window.removeEventListener("click", afterClick, true);
      if (drags.current === drag) dragging.current = false;
    };
    const afterClick = () => setTimeout(settle);
    // Only a touch held still, then lifted, sends a click: a mouse drag's is stopped by dnd kit before the page
    // sees it, and a touch that moved sends none. That click comes before the drop, or some 20ms after it,
    // when a timeout of 0 has long run, and it would unpick what the slow tap picked. So after a slow touch
    // the drag lasts until the next click's handlers have run, or 300ms if none comes; after any other, until
    // a timeout of 0, as a click then is a real one.
    const { activatorEvent } = event.operation;
    if (slowTap && activatorEvent instanceof PointerEvent && activatorEvent.pointerType === "touch") {
      window.addEventListener("click", afterClick, true);
      setTimeout(settle, 300);
    } else {
      setTimeout(settle);
    }
    if (event.canceled) return;
    const { source } = event.operation;
    if (!isSortable(source)) return;
    if (source.initialIndex !== source.index) {
      setPicked(null);
      moveTo(source.initialIndex, source.index);
    } else if (slowTap) {
      tap(source.index);
    }
  }

  function takeOff(entry: Entry) {
    // The sheet shows the chosen name before it opens, not the one before (react.dev, "flushSync").
    flushSync(() => setLeaving(entry));
    sheet.current?.showModal();
  }

  return (
    // Escape unpicks, wherever focus is in the list, the pinned bar's Cancel too.
    <div className="flex flex-col gap-3" onKeyDown={editable ? escape : undefined}>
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
          onDragStart={() => {
            drags.current += 1;
            dragging.current = true;
            travel.current = 0;
          }}
          // dnd kit runs this in a transition, and ends the drop only once that has rendered. A save still going is a
          // transition too, and React holds back every transition until all are done (react.dev, "useTransition"), so a
          // drop made while the last move saved hung until it had (in Storybook, whose save never ends, for good). So
          // the drop is rendered at once, outside the transition (react.dev, "flushSync"), each time: a drop that
          // changes nothing too.
          onDragEnd={(event) =>
            flushSync(() => {
              setDrops((count) => count + 1);
              onDrop(event);
            })
          }
        >
          <FollowPointer travelRef={travel} />
          <ol aria-label="On the list" aria-busy={saving || undefined} className="divide-y divide-border">
            {ordered.map((entry, index) => (
              <Row
                key={entry.id}
                entry={entry}
                index={index}
                waiting={!off && index >= places.playing}
                editable={editable}
                picked={index === pickedAt}
                onTap={() => !dragging.current && tap(index)}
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
        <PickBar statusId={statusId} cancelRef={cancelButton} onCancel={cancel} onOtherPick={() => setPicked(null)}>
          {announcement}
        </PickBar>
      )}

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
