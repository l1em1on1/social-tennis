import { notices } from "@/lib/writes/core";

const subFor = (replaced: string): string => `sub for ${replaced}`;

export const gameWords = {
  title: "Match",
  back: { toHome: "Back to Home", toLadder: "Back to the ladder" },
  stage: (number: number) => `Stage ${number}`,
  where: ({ league, division, stage, closed }: { league: string; division: number; stage: number; closed: boolean }) =>
    `${league} · Division ${division} · Stage ${stage}${closed ? " (closed)" : ""}`,
  leftTheLeague: (names: string[]) =>
    `${names.join(" and ")} left the league, so this game won't be played: a manager will mark it not played.`,
  history: { title: "History", hint: "Every change stays here: who, when, and from what to what." },
  format: "Format",
  cantScore: "You can't enter this score",
  calendar: {
    title: ([first, second]: [string, string]) => `Tennis: ${first} v ${second}`,
    description: ({ league, club, division, stage }: { league: string; club: string; division: number; stage: number }) =>
      `${league}, ${club}. Division ${division}, Stage ${stage}.`,
  },
};

export const gameStatusWords = {
  played: "Played",
  retirement: "Retirement",
  walkover: "Walkover",
  void: "Void",
  withdrawn: "Withdrawn",
  pending: "Score needed",
  confirm: "Confirm score",
  queried: "Score queried",
};

export const resultWords = {
  score: {
    title: "Score",
    won: "won",
    wonEarly: "won when the game stopped early",
    playedOn: (date: string) => `played ${date}`,
    recordedBy: (manager: string | null) => `recorded by ${manager ? `${manager} (manager)` : "a manager"}`,
    enteredBy: (player: string | null) => `entered by ${player ?? "a player"}`,
    settle: "Settle the score (manager)",
    correct: "Correct the score",
    override: "Override score (manager)",
    overrideAfterClose: (stage: string) => `${stage} is closed. An override is kept in the score's history.`,
    closed: (stage: string) => `🔒 ${stage} is closed.`,
    closedHint: "This score can't be changed any more. If it's wrong, ask the manager to fix it.",
  },
  table: { caption: "Score, set by set", games: "Games won", side: "Side", won: "won" },
  notPlayed: {
    title: "Not played",
    hint: "A manager marked this game as not played, so it doesn't count for either side.",
    undo: "Undo: it can still be played",
    undoing: "Undoing…",
  },
  none: {
    title: "No score yet",
    stageClosed: (stage: string) => `${stage} closed without a score for this game, so the manager sorts it out.`,
    leaving: "If it was played before they left, its score can still go in.",
    playBy: "Play it by",
    whoEnters: "Whoever plays can enter the score.",
    enter: "Enter score",
    record: "Record the score (manager)",
    subEnters: ({ substitute, player }: { substitute: string; player: string }) =>
      `${substitute} is playing for ${player} in this game, so they enter the score.`,
    notTheirs: (player: string) => `${player} doesn't play in this game, so can't enter its score.`,
    markNotPlayed: "Mark not played (manager)",
    marking: "Marking…",
    markHint: "Then it doesn't count for either side. You can undo it while the Stage is open.",
  },
};

export const scoreHistoryWords = {
  label: "Changes to the score",
  did: {
    Entered: "entered it",
    Corrected: "corrected it",
    Overridden: "overrode it",
    Recorded: "recorded it",
    Accepted: "accepted the other side's score",
  },
  someone: "Someone",
  manager: (name: string | null) => (name ? `${name} (manager)` : "A manager"),
  to: "to",
  won: (side: string) => `${side} won`,
  wonByRetirement: (side: string) => `ret., ${side} won`,
  playedOn: (date: string) => `played ${date}`,
};

export const confirmScoreWords = {
  confirmedBy: (player: string) => `✓ Confirmed by ${player}.`,
  settled: "✓ Settled by a manager.",
  asked: {
    label: "Confirm the score",
    title: "Is this score right?",
    deadline: (when: string) => `If you don't answer by ${when}, it stands.`,
    confirm: "Yes, confirm it",
    query: "No, I have a different score",
  },
  waiting: ({ side, until }: { side: string; until: string }) =>
    `Waiting for ${side} to confirm it. With no answer by ${until}, it stands.`,
  queried: {
    label: "Score queried",
    title: (player: string | null) => `${player ?? "The other side"} has a different score`,
    hint: "The score above counts until this is settled. If you can't agree, a manager decides.",
    accept: "Accept their score",
    confirmAfterAll: "Confirm the score above after all",
    change: "Change what you said",
  },
  confirming: "Confirming…",
  accepting: "Accepting…",
};

export const arrangeWords = {
  title: "When to play",
  agreedFor: (when: string) => `Agreed for ${when}`,
  setBy: (player: string) => `set by ${player}`,
  addToCalendar: "Add to calendar",
  shared: {
    title: "Days that suit everyone",
    hint: "Tap one to fill it in below.",
    waitingFor: (names: string) => `None yet: waiting for ${names} to say when they're free.`,
    none: "None yet: no day suits everyone.",
  },
  yourAvailability: "Your availability",
  date: { label: "Agreed date", hint: "Any of you can set it or change it. Leave it empty to clear it." },
  start: { label: "Start time", hint: "Needed with the date." },
  court: { label: "Court (optional)", hint: "For yourselves, e.g. 6 - astro." },
  save: "Save",
  change: "Change",
  pending: "Saving…",
};

export const subWords = {
  title: "Can't make it?",
  label: "Subs",
  badge: "Sub",
  subFor,
  named: "Subs in this game",
  takeOut: {
    submit: "Take out",
    label: ({ substitute, replaced }: { substitute: string; replaced: string }) => `Take out ${substitute}, ${subFor(replaced)}`,
    pending: "Taking out…",
  },
  intro: {
    forYou: "Someone from the club can play this game for you. Sort it out with them first, then pick them here.",
    forAnyone: "Someone from the club can play this game for a player who can't make it. Sort it out with them first, then pick them here.",
  },
  pick: "Pick a sub",
  whoCant: "Who can't play?",
  you: (player: string) => `${player} (you)`,
  who: {
    forYou: "Who's playing for you?",
    instead: "Who's playing instead?",
    hint: "Anyone from the club who isn't in this game already.",
    list: "Club members",
    placeholder: "Type a name…",
  },
  submit: "Save the sub",
  pending: "Saving…",
  hint: "They play this game only: they arrange it and enter its score. Every other game stays the same.",
};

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
