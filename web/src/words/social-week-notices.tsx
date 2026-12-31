import type { ReactNode } from "react";
import { notices, type RefusedWords } from "@/lib/writes/core";
import { didntSave, THINGS_MOVED } from "@/words/writes";
import { socialDrawWords } from "@/words/social-draw";
import { DRAW_MOVED, SOCIAL_ENDED } from "@/words/social-ended";
import { socialFormWords } from "@/words/social-form";

/** A score's notices, which the members' page shows too, are in `words/social-score-notices.tsx`. */

export const socialWeekNotices = notices("week", {
  refused: {
    "social-ended": didntSave(SOCIAL_ENDED),
    "session-started": didntSave(socialFormWords.weekStarted),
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

const nobodyAsked = (description: string): RefusedWords => ({ title: "Nobody was asked", description });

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

const onTheList = (name: string): ReactNode => (
  <>
    Done! <strong>{name}</strong> is on the list, at the end.
  </>
);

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

const notMade = (description: string): RefusedWords => ({ title: "The draw wasn't made", description });

export const drawNotices = notices("draw", {
  refused: {
    "too-few-to-draw": notMade(socialDrawWords.tooFew),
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

const notTakenAway = (description: string): RefusedWords => ({ title: "The draw wasn't taken away", description });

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
