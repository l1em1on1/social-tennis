import { ErrorState } from "@/components/ui/states";
import { SOCIAL_ENDED, THINGS_MOVED } from "@/lib/social";
import { notices, type Query } from "@/lib/writes/core";

/**
 * What a week's page for its managers says about a write sent back to it (#288, ADR-0042), by the place on the page
 * it's about. `lib/actions.ts` lands its writes here, and the page reads them, so a code can't be sent that has no
 * words. A score's, which the members' page shows too, are in `components/social-score-notices.tsx`.
 */

const didntSave = (description: string) => ({ title: "That didn't save", description });

/** The week itself (#15): opened early, cancelled or brought back, or its settings changed. */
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

const onTheList = (name: string) => (
  <>
    Done! <strong>{name}</strong> is on the list, at the end.
  </>
);

/** Its list (#15): put in a new order, a member or a guest added, or anyone taken off, by name. */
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
      description: "Give them a name of up to 100 characters, and a rating from 1 to 10,000, or none.",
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
 * Its draw (#16): a slot for making it, taking it away and changing it, since a type means a different thing for each. A
 * week started can't be drawn again, but its names can still be swapped. The words are the API's titles (#333), except
 * where the page only offers what's allowed, so a refusal means things moved under it.
 */

/** A change to the draw with no words of its own, such as one to a draw made again under it. */
const DRAW_MOVED = "Things moved while you were looking at the draw. Have a look and try again.";

const notMade = (description: string) => ({ title: "The draw wasn't made", description });

/** Made, or made again. */
export const drawNotices = notices("draw", {
  refused: {
    "too-few-to-draw": notMade("There aren't enough in for a court yet, so there's nothing to draw."),
    "no-courts": notMade("This week has no court to play on, so there's nothing to draw. Pick one for it first."),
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

const notTakenAway = (description: string) => ({ title: "The draw wasn't taken away", description });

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
export function WeekNotice({ query, ins }: { query: Query; ins: readonly { playerId: string | null; name: string }[] }) {
  const notice =
    socialWeekNotices.read(query) ??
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
  return (
    <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
      {said}
    </p>
  );
}
