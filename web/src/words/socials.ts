import { courtName } from "@/words/courts";

export const gameCount = (games: number): string => `${games} ${games === 1 ? "game" : "games"}`;

export const socialWords = {
  title: "Social",
  when: ({ weekday, start, end }: { weekday: string; start: string; end: string }) => `${weekday}s, ${start}–${end}`,
  back: "Back to Socials",
  noPlayer: { title: "Tell us your name first", description: "Save it on Home, then join a club and its socials." },
  noClub: {
    title: "Join a club first",
    description: "Socials belong to a club. Ask your club's manager for its join link, or to add you.",
  },
  none: (club: string) => ({ title: "No socials yet", description: `When a social starts at ${club}, it shows up here.` }),
  noneRunning: (club: string) => ({ title: "No socials running", description: `When a new one starts at ${club}, it shows up here.` }),
  ended: "Ended",
  endedAt: (club: string) => `Ended socials at ${club}`,
  replies: (name: string) => `Your replies to ${name}`,
  noWeeks: "No weeks to come.",
  reply: "Reply",
  seeWeek: "See the week",
  weekLink: ({ action, name, date }: { action: string; name: string; date: string }) => `${action}: ${name}, ${date}`,
  allWeeks: "All its weeks",
  allWeeksLink: (name: string): string => `${socialWords.allWeeks}: ${name}`,
  coming: "Coming up",
  future: "Weeks to come",
  noFuture: "None: the social has no weeks left.",
  past: "Past weeks",
  noPast: "None yet: its first week is still to come.",
  manage: "Run it on Manage",
  changedWithNote: "Changed, with a note",
  changed: "Changed",
  note: "With a note",
  status: { Upcoming: "Not open yet", Open: "Open", Started: "Under way", Ended: "Played", Cancelled: "Cancelled" },
  rating: "Your rating here",
  ratings: "Your ratings here",
  fromGames: (games: number) => `from ${gameCount(games)}`,
  ratingHint: "From this social's doubles results alone, past ones included, worked out afresh every night.",
  ratingSeen: {
    byMembers: "Everyone who sees its lists sees the number by the name.",
    byManagers: "Only those who run the social see it.",
  },
};

export const nextSocialWords = {
  title: "Your next social",
  /** A game with no court now, the week having fewer since the draw, says none. */
  first: ({ court, time }: { court: number | null | undefined; time: string }) =>
    `First up${court === null || court === undefined ? "" : `: ${courtName(court)}`} at ${time}.`,
};

export const socialSettingsWords = {
  how: "How it runs",
  settings: "Settings",
  when: "When",
  rounds: "Rounds",
  minutes: (count: number) => `${count} minutes each`,
  courts: "Courts",
  draw: "Draw",
  singles: "Singles",
  for: "For",
  scores: "Scores",
  kept: "Kept",
  notKept: "Not kept",
  first: "First week",
  endedMember: "It's ended. Its past weeks are still here, with their lists.",
  endedManager: "It's ended, so nothing about it changes now.",
  edit: "Change the settings",
  end: "End the social",
  confirm: (name: string) => `End ${name}?`,
  warning: "The weeks already played stay. Every week still to come goes, with its list, the open one too. There's no undoing it.",
  ending: "Ending…",
  endNamed: (name: string) => `End ${name}`,
};
