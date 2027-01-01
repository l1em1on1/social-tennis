import { courtCount, describeCourtsFilled } from "@/words/social-courts";
import { socialListWords } from "@/words/social-list";
import { listPlannerWords as words, whatTakingOffDoes } from "@/words/social-list-planner";
// For `SocialListPlanner` alone, so not an entry of its own ("use client").
import type { ReactNode, RefObject } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeFromSocialList } from "@/lib/actions/social-list";
import type { components } from "@/lib/api/schema";
import { notEnoughIn, type SocialSingles } from "@/lib/social";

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
  if (listed === 0) return <p className="text-sm">{over ? socialListWords.nobody : socialListWords.yet}</p>;
  // A week that's off has nobody playing: the list is kept as it was, for its coming back.
  if (off) return <HowMany count={listed} what={words.listed} note={socialListWords.off} />;
  if (drawn) {
    const note = socialListWords.drawn({ filled: describeCourtsFilled(places), empty: drawn.empty });
    return <HowMany count={playing} what={words.playing} note={note} />;
  }
  if (playing === 0) return <p className="text-sm">{notEnoughIn({ singles, over })}</p>;
  const note = socialListWords.courts({ filled: describeCourtsFilled(places), total: courtCount(courts) });
  return <HowMany count={playing} what={words.playing} note={note} />;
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
        {words.maybesShown(maybes.length)}
      </span>
      <ul aria-label={socialListWords.maybes} className="flex flex-wrap items-center gap-x-2">
        {maybes.map((entry, index) => (
          <li key={entry.id} className="flex min-h-11 items-center">
            <span className="break-words">
              {entry.guest ? socialListWords.guestNamed(entry.name) : entry.name}
              {!editable && index < maybes.length - 1 && ","}
            </span>
            {editable && (
              <IconButton
                icon="personMinus"
                tone="danger"
                label={words.takeOff(entry.name)}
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
    <SheetDialog dialogRef={sheet} title={words.takeOffTitle(leaving?.name)}>
      {leaving && (
        <>
          <p className="text-fg-muted">{whatTakingOffDoes({ name: leaving.name, guest: leaving.guest, over })}</p>
          <form action={removeFromSocialList}>
            <input type="hidden" name="socialId" value={socialId} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="entryId" value={leaving.id} />
            <input type="hidden" name="name" value={leaving.name} />
            <SubmitButton variant="danger" fullWidth pendingLabel={words.takingOff}>
              {words.takeOffConfirm}
            </SubmitButton>
          </form>
        </>
      )}
    </SheetDialog>
  );
}
