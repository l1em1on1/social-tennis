import { notices, type Query } from "@/lib/writes/core";

/**
 * What the Match screen says about a write sent back to it (#288, ADR-0042), by what it was about: the Score (#38,
 * #10), when it's played (#9) and its subs (#11). `lib/actions.ts` lands its writes here, and the screen reads them,
 * so a code can't be sent that has no words. Words that name the Stage take it from the screen ("Stage 1").
 */

/** Its Score entered, corrected, overridden or recorded, or the Game marked not played. */
export const scoreNotices = notices("score", {
  refused: {
    "already-scored": "Someone got there first: here's the score they entered.",
    "not-in-game": "Only the players in this game can enter its score.",
    "stage-closed": (stage: string) => `${stage} has closed, so its players can't change this game's score any more.`,
    "not-scored": "This game has no score to change yet.",
    "not-played": "A manager has marked this game as not played, so there's no score to enter.",
  },
  done: {
    enter: "Got it! The score's in, and everyone in the league can see it.",
    correct: "Got it! The score's corrected, and its history keeps every change.",
    override: "Got it! Your override's in, and the score's history keeps every change.",
    record: "Got it! The score's in. The players in the game can still correct it while the Stage is open.",
    void: "Done! It's marked not played, so it doesn't count for either side.",
    unvoid: "Done! It's back on, so it can be played and scored.",
  },
});

/** The Date, start time and Court its Players agreed. The Score's refusals of the same types talk about scores. */
export const arrangementNotices = notices("arrange", {
  refused: {
    invalid: "That didn't save. Pick a day from the Stage's start to the league's end, and check the court note isn't too long.",
    time: "That didn't save. Add a start time to go with the date.",
    "stage-closed": (stage: string) => `That didn't save. ${stage} has closed, so there's nothing to arrange now.`,
    "not-in-game": "That didn't save. Only the players in this game can arrange it.",
    "not-played": "That didn't save. A manager has marked this game as not played.",
    "already-scored": "That didn't save. This game has a score now, so it's been played.",
    "side-withdrawn": "That didn't save. Someone in this game has left the league, so it won't be played.",
  },
  done: {
    arranged: "All set! Everyone in the game can see when it's on.",
    unarranged: "Done! There's no agreed date now. Any of you can set one.",
  },
});

/** A sub named, or taken out. The League's Manager page turns subs on and off, in a slot of its own ("subs"). */
export const subNotices = notices("sub", {
  refused: {
    who: "That didn't save. Pick who can't play, then save again.",
    pick: "That didn't save. Pick who's playing from the list, then save again.",
    "not-member": "That didn't save. They're not a member of the club any more. Pick someone else.",
    "already-in-game": "That didn't save. They're already playing in this game. Pick someone else.",
    "substitutes-off": "That didn't save. The league's manager has turned subs off.",
    "team-withdrawn": "That didn't save. That team has left the league, so its games aren't played.",
    "already-scored": "That didn't save. This game has a score now, so who played it is settled.",
    "stage-closed": (stage: string) => `That didn't save. ${stage} has closed.`,
    "not-played": "That didn't save. A manager has marked this game as not played.",
    "not-on-side": "That didn't save. Only a player on that side, or the league's manager, can pick their sub.",
  },
  done: {
    named: "All set! The sub plays this game now: they arrange it and enter its score.",
    removed: "Done! The sub's out, and the regular player is back in for this game.",
  },
});

/** What became of the write the Match screen was sent back with, under its heading. */
export function GameNotice({ query, stage }: { query: Query; stage: string }) {
  const notice = scoreNotices.read(query) ?? arrangementNotices.read(query) ?? subNotices.read(query);
  if (!notice) return null;
  const tone = notice.kind === "done" ? "border-success bg-success-muted" : "border-border bg-surface-muted";
  return (
    <p role="status" className={`rounded-md border ${tone} px-4 py-3 text-sm`}>
      {typeof notice.words === "function" ? notice.words(stage) : notice.words}
    </p>
  );
}
