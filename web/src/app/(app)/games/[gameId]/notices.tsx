import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { didntSave, notices, type Query } from "@/lib/writes/core";

/** Words that name the Stage take it from the screen ("Stage 1"). */

/** Why this reader can't give the Game a Score. */
const CANT_SCORE = {
  "not-in-game": "Only the players in this game can enter its score.",
  "stage-closed": (stage: string) => `${stage} has closed, so its players can't change this game's score any more.`,
  "not-played": "A manager has marked this game as not played, so there's no score to enter.",
} as const;

export const scoreNotices = notices("score", {
  refused: {
    "already-scored": "Someone got there first: here's the score they entered.",
    ...CANT_SCORE,
    "not-scored": "This game has no score to change yet.",
    "score-changed": "The score changed while you were looking. Here it is now: have another look.",
    "nothing-to-answer": "There's nothing left to answer: this score's settled, or the time to answer it is up.",
    "score-to-answer": "The other side entered this score and it's waiting for you: confirm it, or say what you have.",
  },
  done: {
    enter: "Got it! The score's in, and everyone in the league can see it.",
    correct: "Got it! The score's corrected, and its history keeps every change.",
    override: "Got it! Your override's in, and the score's history keeps every change.",
    keep: "Done! The score stays as it was, and that settles it.",
    confirm: "Thanks! The score's confirmed.",
    query: "Got it! The other side can see your score now, and accept it.",
    accept: "Thanks! The score's changed to theirs, and that settles it.",
    record: "Got it! The score's in. The players in the game can still correct it while the Stage is open.",
    void: "Done! It's marked not played, so it doesn't count for either side.",
    unvoid: "Done! It's back on, so it can be played and scored.",
  },
});

/** Nothing was entered, so nothing failed to save. */
export const scoreFormClosedNotices = notices("score-form-closed", { refused: CANT_SCORE });

/** The Date, start time and Court its Players agreed. The Score's refusals of the same types talk about scores. */
export const arrangementNotices = notices("arrange", {
  refused: {
    invalid: "Pick a day from the Stage's start to the league's end, and check the court note isn't too long.",
    time: "Add a start time to go with the date.",
    "stage-closed": (stage: string) => `${stage} has closed, so there's nothing to arrange now.`,
    "not-in-game": "Only the players in this game can arrange it.",
    "not-played": "A manager has marked this game as not played.",
    "already-scored": "This game has a score now, so it's been played.",
    "side-withdrawn": "Someone in this game has left the league, so it won't be played.",
  },
  done: {
    arranged: "All set! Everyone in the game can see when it's on.",
    unarranged: "Done! There's no agreed date now. Any of you can set one.",
  },
});

export const subNotices = notices("sub", {
  refused: {
    who: "Pick who can't play, then save again.",
    pick: "Pick who's playing from the list, then save again.",
    "not-member": "They're not a member of the club any more. Pick someone else.",
    "already-in-game": "They're already playing in this game. Pick someone else.",
    "substitutes-off": "The league's manager has turned subs off.",
    "team-withdrawn": "That team has left the league, so its games aren't played.",
    "already-scored": "This game has a score now, so who played it is settled.",
    "stage-closed": (stage: string) => `${stage} has closed.`,
    "not-played": "A manager has marked this game as not played.",
    "not-on-side": "Only a player on that side, or the league's manager, can pick their sub.",
  },
  done: {
    named: "All set! The sub plays this game now: they arrange it and enter its score.",
    removed: "Done! The sub's out, and the regular player is back in for this game.",
  },
});

export function GameNotice({ query, stage }: { query: Query; stage: string }): ReactNode {
  const closed = scoreFormClosedNotices.read(query);
  const notice = closed ?? scoreNotices.read(query) ?? arrangementNotices.read(query) ?? subNotices.read(query);
  if (!notice) return null;
  const words = typeof notice.words === "function" ? notice.words(stage) : notice.words;
  if (closed) return <ErrorState title="You can't enter this score" description={words} />;
  return notice.kind === "refused" ? <ErrorState {...didntSave(words)} /> : <DoneState tone="success">{words}</DoneState>;
}
