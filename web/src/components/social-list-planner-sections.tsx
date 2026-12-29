// For `SocialListPlanner` alone, so not an entry of its own ("use client").
import type { ReactNode, RefObject } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeFromSocialList } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { courtCount, describeCourtsFilled, notEnoughIn, type SocialSingles } from "@/lib/social";

type Entry = components["schemas"]["SocialListEntry"];

/** The list's cut, or the draw's. */
export type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/** A draw's places and how many are empty (`drawPlaces`), and the courts it's on. */
export type DrawnPlaces = { places: number; empty: number; doublesCourts: number; singlesCourts: number };

function HowMany({ count, what, note }: { count: number; what: string; note: string }): ReactNode {
  return (
    <p className="text-sm">
      <span className="font-semibold">
        {count} {what}
      </span>{" "}
      <span className="text-fg-muted">· {note}</span>
    </p>
  );
}

export function WhoPlays({
  listed,
  playing,
  places,
  courts,
  singles,
  drawn,
  over,
  off,
}: {
  /** How many are on the list, playing or waiting. */
  listed: number;
  playing: number;
  places: Places;
  courts: number;
  singles: SocialSingles;
  drawn: DrawnPlaces | null;
  over: boolean;
  off: boolean;
}): ReactNode {
  if (listed === 0) return <p className="text-sm">{over ? "Nobody's on the list." : "Nobody's in yet."}</p>;
  // A week that's off has nobody playing: the list is kept as it was, for its coming back.
  if (off) return <HowMany count={listed} what="in" note="it's off, so nobody plays" />;
  if (drawn) {
    const empty = drawn.empty === 0 ? "" : `, ${drawn.empty === 1 ? "a place" : `${drawn.empty} places`} empty`;
    return <HowMany count={playing} what="playing" note={`in the draw, on ${describeCourtsFilled(places)}${empty}`} />;
  }
  if (playing === 0) return <p className="text-sm">{notEnoughIn({ singles, over })}</p>;
  return <HowMany count={playing} what="playing" note={`${describeCourtsFilled(places)}, of ${courtCount(courts)}`} />;
}

export function Maybes({
  maybes,
  editable,
  onTakeOff,
}: {
  maybes: Entry[];
  editable: boolean;
  onTakeOff: (entry: Entry) => void;
}): ReactNode {
  return (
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
                onClick={() => onTakeOff(entry)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function whatTakingOffDoes(entry: Entry, over: boolean): string {
  const comesOff = `${entry.name} comes off this week's list`;
  if (entry.guest) return `${comesOff}.`;
  if (over) return `${comesOff}, with no reply. Replies are closed, so only a manager can put them back.`;
  return `${comesOff}, with no reply. They can reply again, and go to the end.`;
}

export function TakeOffSheet({
  sheet,
  leaving,
  socialId,
  date,
  over,
}: {
  sheet: RefObject<HTMLDialogElement | null>;
  leaving: Entry | null;
  socialId: string;
  date: string;
  over: boolean;
}): ReactNode {
  return (
    <SheetDialog dialogRef={sheet} title={leaving ? `Take ${leaving.name} off the list?` : "Take them off the list?"}>
      {leaving && (
        <>
          <p className="text-fg-muted">{whatTakingOffDoes(leaving, over)}</p>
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
  );
}
