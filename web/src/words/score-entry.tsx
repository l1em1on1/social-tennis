import { notices } from "@/lib/writes/core";

const underYourName = "It's saved under your name, with the score it replaces, and everyone in the league can see it.";

export const scorePageWords = {
  title: "Score",
  back: "Back to the game",
  heading: {
    enter: "Enter score",
    correct: "Correct the score",
    override: "Override the score",
    record: "Record the score",
    query: "What score do you have?",
  },
  standing: {
    byManager: (playedOn: string) => `Recorded by a manager, played ${playedOn}.`,
    byPlayer: ({ player, playedOn }: { player: string | null; playedOn: string }) =>
      `Entered by ${player ?? "a player"}, played ${playedOn}.`,
  },
  actingAs: {
    enter: (player: string) => `You're entering it as ${player}.`,
    correct: (player: string) => `You're correcting it as ${player}.`,
    query: (player: string) => `You're answering it as ${player}.`,
  },
};

export const scoreFormWords = {
  playedOn: {
    label: "Date played",
    hint: ({ from, today }: { from: string; today: string }) => `From ${from} to today, ${today}.`,
    outside: "Pick a day from the Stage's start to today.",
  },
  set: {
    only: "Set",
    numbered: (number: number) => `Set ${number}`,
    matchTiebreak: "Match tiebreak",
    firstToTen: "First to 10",
    decidingToCome: "Only at one set all",
    games: ({ set, side }: { set: string; side: string }) => `${set}, ${side}`,
  },
  tiebreak: {
    title: "Tiebreak points",
    at: (games: number) => `at ${games}–${games}`,
    points: ({ set, side }: { set: string; side: string }) => `${set} tiebreak, ${side}`,
  },
  retirement: {
    label: "Retirement",
    switch: "Stopped early (retirement)",
    hint: "Injury, rain, court time up. Enter the sets as they stood.",
    whoWon: "Who won?",
  },
  note: "Anything to add? (optional)",
  soFar: "Score so far",
  verdict: {
    needsWinner: "Pick who won the game that stopped early.",
    unchanged: {
      correct: "Change something to save a correction.",
      override: "Change something to save an override.",
      query: "That's the score they entered. Change it to what you have.",
    },
    wins: (side: string) => `${side} wins`,
    winsByRetirement: (side: string) => `${side} wins (retirement)`,
  },
  about: {
    enter: undefined,
    correct: underYourName,
    override: underYourName,
    record: "It's recorded as a manager's, and the players in the game can still correct it while the Stage is open.",
    query: "The side that entered the score can accept yours. If you can't agree, a manager decides. Everyone in the league can see it.",
    keep: "The score stays as it is, and the game says a manager settled it.",
  },
  save: {
    enter: "Save score",
    correct: "Save correction",
    override: "Save override",
    record: "Save score",
    query: "Send your score",
    keep: "Keep this score",
  },
  pending: "Saving…",
  changed: { what: "Someone changed this score while you had it open.", next: "Here it is now: make your change again." },
  invalid: "Some of the values weren't ones this form offers. Reload and try again.",
};

/**
 * The Score changed while the form was open (ADR-0018), so it starts again from
 * the new one. Any other refusal lands on the Match screen.
 */
export const scoreFormNotices = notices("score-form", {
  refused: {
    "score-changed": (
      <>
        <strong>{scoreFormWords.changed.what}</strong> {scoreFormWords.changed.next}
      </>
    ),
  },
});
