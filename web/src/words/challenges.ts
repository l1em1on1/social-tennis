import type { components } from "@/lib/api/schema";
import { notices } from "@/lib/writes/core";
import { didntSave } from "@/words/writes";

type Schemas = components["schemas"];

const over = didntSave("This challenge is over: someone said no or called it off, or its day has passed.");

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
    player: ({ name, level }: { name: string; level?: number | null }) => (level ? `${name} · level ${level}` : name),
    scoring: "How will you score it?",
    sets: "Sets",
    games: "Games won",
    gamesHint: "Play for as long as you like, then put in how many games each side won.",
    kind: "What kind of game is it?",
    kindHint: {
      Friendly: "Just for fun: it never counts towards anyone's rating.",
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
    hint: "We'll tell the others. You can always send a new one.",
    confirm: "Yes, call it off",
  },
  scoring: "Scoring",
  gamesWon: "Games won by each side",
};

/** Said by the form, which keeps what was picked. */
export const challengeRefusals = {
  "same-player-twice": "You've picked the same person twice. Everyone plays once.",
  "not-a-club-member": "Someone you picked isn't in the club any more. Pick someone else.",
  "too-many-challenges": "You've got 10 challenges still to come. Play one or call one off first.",
};

export const challengeNotices = notices("challenge", {
  refused: {
    "challenge-over": over,
    "challenge-accepted": didntSave("You've said yes to this one already. To get out of it, call it off."),
  },
  done: {
    made: "Sent! We'll tell you when everyone's in.",
    accepted: "Got it! You're in.",
    declined: "Got it. We've told the others it's off.",
    changed: "All set! We've told the others.",
    cancelled: "Done! It's off, and we've told the others.",
  },
});
