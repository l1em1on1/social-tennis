import type { components } from "@/lib/api/schema";
import { notices } from "@/lib/writes/core";
import { didntSave } from "@/words/writes";

type Schemas = components["schemas"];

const over = didntSave("This challenge is over.");

export const challengeWords = {
  challenge: "Challenge someone",
  title: "Challenge",
  card: {
    title: "Challenges",
    label: "Your challenges",
    none: "Fancy a game outside your league? Pick who, when and where, and we'll ask them.",
  },
  back: "Back to Home",
  club: {
    title: "Which club?",
    hint: "You can challenge people in the same club as you.",
    none: { title: "Join a club first", description: "You can challenge people in the same club as you." },
  },
  state: {
    yours: "Your answer",
    Waiting: "Waiting",
    On: "On",
    Declined: "Off",
    Cancelled: "Off",
    Expired: "Out of time",
  } satisfies Record<Schemas["ChallengeState"] | "yours", string>,
  kind: {
    Counts: "Counts",
    Friendly: "Friendly",
    Private: "Private",
  } satisfies Record<Schemas["ChallengeKind"], string>,
  form: {
    playingAs: (name: string) => `You're playing as ${name}.`,
    failed: "That didn't send",
    fix: "Fix what's marked below and try again.",
    format: "What are you playing?",
    singles: "Singles",
    doubles: "Doubles",
    opponent: "Who are you challenging?",
    partner: "Your partner",
    firstOpponent: "First opponent",
    secondOpponent: "Second opponent",
    placeholder: "Type a name…",
    members: "Club members",
    looking: "Looking…",
    lookFailed: "That search didn't work. Try again.",
    pick: "Pick someone from the list.",
    level: (level: number) => `level ${level}`,
    scoring: "How will you score it?",
    sets: "Sets",
    games: "Games won",
    gamesHint: "Play for as long as you like, then put in how many games each side won.",
    kind: "What kind of game is it?",
    kindHint: {
      Counts: "It counts towards your ratings. Its score goes in the club's stats, and the club's managers can see it.",
      Friendly: "It doesn't count towards anyone's rating. Its score goes in the club's stats, and the club's managers can see it.",
      Private: "Only the players in it ever see it.",
    } satisfies Record<Schemas["ChallengeKind"], string>,
    send: "Send the challenge",
    sending: "Sending…",
    everyone: "It's on once everyone says yes.",
  },
  when: {
    title: "When and where",
    date: "Date",
    start: "Start time (optional)",
    court: { label: "Court (optional)", hint: "For yourselves, e.g. 6 - astro." },
    day: "Pick a day.",
    hint: "Any of you can change this, and nobody has to say yes again.",
    save: "Save the change",
    saving: "Saving…",
  },
  answer: {
    title: "Are you in?",
    both: (names: string) => `One answer for ${names}.`,
    yes: { one: "Yes, I'm in", both: "Yes, we're in" },
    saying: "Saving…",
    no: "No, can't make it",
    noTitle: "Say no to this challenge?",
    noHint: "That calls it off for everyone. To play on another day, change the date instead.",
    noConfirm: "Yes, say no",
  },
  players: {
    title: "Who's in",
    in: "Said yes",
    waiting: "Waiting",
  },
  on: "It's on! Everyone said yes.",
  waitingFor: (names: string) => `Waiting for ${names} to say yes.`,
  ended: {
    Declined: (name: string | null) => `${name ?? "Someone"} can't make it, so it's off.`,
    Cancelled: (name: string | null) => (name ? `${name} cancelled it.` : "Someone in it has left the club, so it's off."),
    Expired: "Its day passed before everyone said yes.",
  },
  cancel: {
    open: "Call it off",
    title: "Call this challenge off?",
    hint: "That calls it off for everyone. You can always send a new one.",
    confirm: "Yes, call it off",
  },
  score: {
    back: "Back to the challenge",
    none: "Played it? Either side can put the score in, and the other side confirms it.",
    games: "Games won",
    gamesToPlay: "Put in how many games each side won.",
    level: "It's level",
    final: "✓ That's the final score.",
    waitingQueried: (side: string) => `Waiting for ${side}. It doesn't count until one side says yes to the other's score.`,
    queriedHint: "It doesn't count until one side says yes to the other's score.",
    about: {
      enter: "The other side has 3 days to say if it's right. With no answer, it stands.",
      correct: "The other side is asked about this one instead.",
      query: "The other side is asked if yours is right. It doesn't count until one side says yes.",
    },
  },
  results: {
    title: "Challenge results",
    open: "Past results",
    back: "Back to your results",
    whose: (name: string) => `The ones ${name} has played.`,
    none: "No results yet. A challenge shows up here once its score is settled.",
    level: "Level",
    pages: "results",
  },
  manage: {
    title: "Challenges",
    results: "Challenge results",
    back: "Back to Manage",
    off: "Members can challenge each other to a game. New ones don't count towards ratings, unless you switch it on.",
    on: "Members can challenge each other to a game, and pick whether it counts towards their ratings.",
    switchOn: "Let them count towards ratings",
    switchOff: "Stop new ones counting",
    guide: "The ones with a settled score, latest first. Private ones aren't here: only their players see those.",
    none: "None played yet.",
    won: (side: string) => `${side} won`,
  },
  scoring: "Scoring",
  gamesWon: "Games won by each side",
};

/** Said by the form, which keeps what was picked. */
export const challengeRefusals = {
  "same-player-twice": "You've picked the same person twice. Everyone plays once.",
  "not-a-club-member": "Someone you picked isn't in the club any more. Pick someone else.",
  "challenges-dont-count": "The club doesn't count challenges towards ratings any more. Pick Friendly or Private.",
  "too-many-challenges": "You've sent 10 challenges still to come. Call one of those off, or wait until one's day has passed.",
};

export const challengeNotices = notices("challenge", {
  refused: {
    "challenge-over": over,
    "challenge-accepted": didntSave("You've said yes to this one already. To get out of it, call it off."),
    "challenge-not-yet": didntSave("It can't have a score yet: everyone has to say yes first, and its day has to come."),
    "game-scored": didntSave("This challenge has its score already, so that can't change any more."),
    "score-changed": didntSave("The score changed while you were looking. Here it is now: have another look."),
    "nothing-to-answer": didntSave("There's nothing for you to answer now. Here's how it stands."),
  },
  done: {
    made: "Sent! It's on once everyone says yes.",
    accepted: "Got it! You're in.",
    declined: "Got it. It's off.",
    changed: "All set! Your change is saved.",
    cancelled: "Done! It's off.",
    scored: "Saved! The other side's been asked if it's right.",
    confirmed: "Done! That's the final score.",
  },
});
