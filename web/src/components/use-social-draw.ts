// For `SocialDraw` alone, so not an entry of its own ("use client").
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { type Change, changed, type Entry, type Shown } from "@/components/social-draw-change";
import { type TapPick, usePick } from "@/components/ui/pick-bar";
import { giveSocialDrawPlace, swapInSocialDraw } from "@/lib/actions/social-draw";
import type { DrawPlace } from "@/lib/social";
import { drawFillWords, drawTapWords } from "@/words/social-draw";

/** Waiting for a second tap. */
type Picked = { kind: "place"; round: number; place: number; name: string | null } | { kind: "waiting"; entry: Entry };

/** What a round's places need to be tapped. */
export interface PlaceTaps {
  hint: string;
  idOf: (round: number, place: number) => string;
  isPicked: (round: number, place: number) => boolean;
  tap: (round: number, spot: DrawPlace) => void;
}

/** The same for those waiting. */
export interface WaitingTaps {
  idOf: (entryId: string) => string;
  isPicked: (entryId: string) => boolean;
  tap: (entry: Entry) => void;
}

export interface DrawTaps {
  shown: Shown;
  saving: boolean;
  /** For the page's status line. */
  announcement: string;
  anyPicked: boolean;
  places: PlaceTaps;
  waiting: WaitingTaps;
  /** Its names go out of sight, so one picked there is unpicked. */
  hideRound: (round: number) => void;
  escape: TapPick<Picked>["escape"];
  pickBar: TapPick<Picked>["bar"];
}

/**
 * A change shows at once and is saved at once; if it's refused, the line takes
 * back its "Done!", and the page shows the draw as it is and says why.
 */
export function useSocialDraw({ socialId, date, draw }: { socialId: string; date: string; draw: Shown }): DrawTaps {
  // As it shows until the page comes back with it saved (react.dev, "useOptimistic").
  const [shown, change] = useOptimistic<Shown, Change>(draw, changed);
  const words = drawTapWords(shown.rounds.some((round) => round.scored));
  const [announcement, setAnnouncement] = useState("");
  const [saving, startTransition] = useTransition();
  // Where focus goes if its control goes: someone given an empty place leaves the line, and nobody takes their spot.
  const refocus = useRef<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    if (document.activeElement === document.body) document.getElementById(id)?.focus();
  }, [shown]);

  const placeId = (round: number, place: number): string => `draw-${date}-${round}-${place}`;
  const waitingId = (entryId: string): string => `not-drawn-${date}-${entryId}`;
  const pick = usePick<Picked>({
    say: setAnnouncement,
    toggleOf: (held) => (held.kind === "place" ? placeId(held.round, held.place) : waitingId(held.entry.id)),
  });
  const { picked } = pick;

  function save(next: Change, done: string): void {
    pick.letGo();
    setAnnouncement(done);
    startTransition(async () => {
      change(next);
      const written =
        next.kind === "swap"
          ? await swapInSocialDraw(socialId, date, next.round, next.first, next.second)
          : await giveSocialDrawPlace(socialId, date, next.place, next.entry.id);
      if (written === "saved") {
        // A message from before (a refusal, the draw made) no longer says how it stands: the page drops it, where it is.
        if (window.location.search) router.replace(window.location.pathname, { scroll: false });
      } else if (written) {
        // Refused: it didn't happen, so the line takes back its "Done!", and the page says why at its top, with the
        // draw as it is now (the action refreshed it).
        setAnnouncement("");
        router.replace(written.refused);
      }
    });
  }

  function give(entry: Entry, to: { round: number; place: number; name: string | null }): void {
    refocus.current = placeId(to.round, to.place);
    save({ kind: "give", place: to.place, entry }, words.gives({ player: entry.name, holder: to.name }));
  }

  const placePicked = (round: number, place: number): boolean =>
    picked?.kind === "place" && picked.round === round && picked.place === place;
  const waitingPicked = (entryId: string): boolean => picked?.kind === "waiting" && picked.entry.id === entryId;

  function tapPlace(round: number, spot: DrawPlace): void {
    const { place } = spot;
    const name = spot.empty ? null : spot.name;
    if (placePicked(round, place)) {
      pick.unpick();
    } else if (picked?.kind === "place" && picked.round === round) {
      save({ kind: "swap", round, first: picked.place, second: place }, words.swapped({ first: picked.name, second: name, round }));
    } else if (picked?.kind === "waiting") {
      give(picked.entry, { round, place, name });
    } else {
      pick.pick({ kind: "place", round, place, name });
      setAnnouncement(words.placePicked({ name, round, someoneWaiting: shown.waiting.length > 0 }));
    }
  }

  function tapWaiting(entry: Entry): void {
    if (waitingPicked(entry.id)) {
      pick.unpick();
    } else if (picked?.kind === "place") {
      give(entry, { round: picked.round, place: picked.place, name: picked.name });
    } else {
      pick.pick({ kind: "waiting", entry });
      setAnnouncement(words.waitingPicked(entry.name));
    }
  }

  return {
    shown,
    saving,
    announcement,
    anyPicked: picked !== null,
    places: {
      hint: shown.waiting.length > 0 ? drawFillWords.tap : drawFillWords.nobody,
      idOf: placeId,
      isPicked: placePicked,
      tap: tapPlace,
    },
    waiting: { idOf: waitingId, isPicked: waitingPicked, tap: tapWaiting },
    hideRound: (round) => {
      if (picked?.kind === "place" && picked.round === round) pick.unpick();
    },
    escape: pick.escape,
    pickBar: pick.bar,
  };
}
