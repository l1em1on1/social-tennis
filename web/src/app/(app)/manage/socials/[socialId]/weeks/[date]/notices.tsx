import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { DRAW_MOVED, SOCIAL_ENDED } from "@/lib/social";
import { didntSave, notices, THINGS_MOVED, type Query, type RefusedWords } from "@/lib/writes/core";

/**
 * What a week's page for its managers says about a write sent back to it, by the place on the page it's about. A
 * score's, which the members' page shows too, are in `components/social-score-notices.tsx`.
 */

/** The week itself: opened early, cancelled or brought back, or its settings changed. */
export const socialWeekNotices = notices("week", {
  refused: {
    "social-ended": didntSave(SOCIAL_ENDED),
    "session-started": didntSave("This week has started, so it stays as it is now."),
    "session-cancelled": { title: "That week didn't open", description: "It's cancelled. Bring it back first, then open it." },
    changed: didntSave(THINGS_MOVED),
  },
  done: {
    opened: "Done! This week is open for replies now, and you can add to its list.",
    cancelled: "Done! This week is off. Its list stays, in case you bring it back.",
    back: "All set! This week is back on, list and all.",
    saved: "Got it! This week's changes are saved. The list's places follow its courts.",
  },
});

/** A refusal of a call for players. */
const nobodyAsked = (description: string): RefusedWords => ({ title: "Nobody was asked", description });

/** Calling for players. */
export const callNotices = notices("call", {
  refused: {
    "called-lately": nobodyAsked("Someone called for players in the last few hours. Give them time to answer."),
    "session-not-open": nobodyAsked("This week isn't open for replies yet. Open it early first."),
    "session-off": nobodyAsked("This week's social is off. Bring it back first."),
    "session-started": nobodyAsked("This week has started, so replies are closed."),
    "social-ended": nobodyAsked(SOCIAL_ENDED),
    "week-full": nobodyAsked("This week has all the players it needs now."),
    changed: nobodyAsked(THINGS_MOVED),
  },
  done: { called: "Done! We've asked everyone who could play. They'll say In if they can." },
});

/** Someone was added to the week's list. */
const onTheList = (name: string): ReactNode => (
  <>
    Done! <strong>{name}</strong> is on the list, at the end.
  </>
);

/** Its list: put in a new order, a member or a guest added, or anyone taken off, by name. */
export const listNotices = notices("list", {
  refused: {
    "social-ended": didntSave(SOCIAL_ENDED),
    "session-not-open": didntSave("This week isn't open yet. Open it early first, then add to its list."),
    "session-off": didntSave("This week's social is off, so its list stays as it is. Bring it back first."),
    "session-ended": didntSave("This week's been played, so its list stays as it was."),
    "list-changed": didntSave("Things moved while you were sorting the list. Have a look and try again."),
    // The form's own, rather than the API's.
    pick: { title: "Nobody was added", description: "Pick a member from the list, then add them." },
    guest: {
      title: "That guest wasn't added",
      description: "Give them a name of up to 100 characters, and a level from 1 to 5, or none.",
    },
    changed: didntSave(THINGS_MOVED),
  },
  done: {
    added: onTheList,
    "guest-added": onTheList,
    removed: (name: string) => (
      <>
        Done! <strong>{name}</strong> is off the list.
      </>
    ),
  },
});

/*
 * Its draw: a slot for making it, taking it away and changing it, since a type means a different thing for each. A week
 * started can't be drawn again, but its names can still be swapped. The words are the API's titles, except where the
 * page only offers what's allowed, so a refusal means things moved under it.
 */

/** A refusal of making the draw. */
const notMade = (description: string): RefusedWords => ({ title: "The draw wasn't made", description });

/** Made, or made again. */
export const drawNotices = notices("draw", {
  refused: {
    "too-few-to-draw": notMade("There aren't enough in for a court yet, so there's nothing to draw."),
    "session-not-open": notMade("This week isn't open yet, so there's nobody to draw."),
    "session-off": notMade("This week's social is off, so there's no draw to make."),
    "session-started": notMade("This week's social has started, so the draw can't be made again. You can still swap names."),
    "social-ended": notMade(SOCIAL_ENDED),
    changed: notMade(DRAW_MOVED),
  },
  done: {
    drawn: "All set! The draw's made, and members can see their rounds now.",
    redrawn: "All set! The draw's made again, from the list as it is now.",
  },
});

/** A refusal of taking the draw away. */
const notTakenAway = (description: string): RefusedWords => ({ title: "The draw wasn't taken away", description });

/** Taken away. */
export const drawRemovalNotices = notices("draw-removal", {
  refused: {
    "session-not-open": notTakenAway("This week isn't open yet, so it has no draw to take away."),
    "session-off": notTakenAway("This week's social is off, so its draw stays as it is."),
    "session-started": notTakenAway("This week's social has started, so its draw stays. You can still swap names."),
    "social-ended": notTakenAway(SOCIAL_ENDED),
    changed: notTakenAway(DRAW_MOVED),
  },
  done: { undrawn: "Done! The draw's gone. The list stays as it is." },
});

/** Two names swapped in a round, or a place given to someone waiting. */
export const drawChangeNotices = notices("draw-change", {
  refused: {
    "session-off": didntSave("This week's social is off, so its draw can't change."),
    "session-ended": didntSave("This week's been played, so its draw stays as it was."),
    "no-draw": didntSave("The draw was taken away while you were looking. Make it again, then swap names."),
    "not-waiting": didntSave("They aren't waiting any more: things moved while you were looking. Have a look and try again."),
    "social-ended": didntSave(SOCIAL_ENDED),
    changed: didntSave(DRAW_MOVED),
  },
});

/**
 * What the page says above its cards about a write sent back to it: what it did, or why it didn't. Whom the list says
 * it about travels beside the notice: a member by the Player id the list has them by (`ins`), since their name isn't
 * on the form, and anyone else by name.
 */
export function WeekNotice({ query, ins }: { query: Query; ins: readonly { playerId: string | null; name: string }[] }): ReactNode {
  const notice =
    socialWeekNotices.read(query) ??
    callNotices.read(query) ??
    listNotices.read(query) ??
    drawNotices.read(query) ??
    drawRemovalNotices.read(query) ??
    drawChangeNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  let said;
  if (typeof notice.words === "string") {
    said = notice.words;
  } else {
    const name = notice.code === "added" ? ins.find((entry) => entry.playerId === query.player)?.name : query.name;
    if (typeof name !== "string") return null;
    said = notice.words(name);
  }
  return <DoneState>{said}</DoneState>;
}
