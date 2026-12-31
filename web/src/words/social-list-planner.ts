import { socialListWords } from "@/words/social-list";

export const listAddWords = {
  title: "Add to the list",
  trigger: "Add a member or a guest",
  everyone: (club: string) => `Every member of ${club} is on the list already.`,
  member: "A member",
  invitedHint: "In at the end of the list. Not invited yet? We'll invite them to the social too, and let them know.",
  memberHint: "In at the end of the list, even if the social isn't for their level or gender.",
  pick: "Pick a member…",
  adding: "Adding…",
  submit: "Add to the list",
  guest: "A guest's name",
  guestHint: "Someone without an account. We keep their name with this week for 24 months.",
  submitGuest: "Add the guest",
  level: "Their level (optional)",
  levelHint: "For even games: 1 to 5, and 5 is the strongest. Not sure? They count as level 1.",
  notSure: "Not sure",
};

export const listPlannerWords = {
  sort: "Drag or tap to sort",
  list: "On the list",
  follows: "The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round.",
  listed: "in",
  playing: "playing",
  maybesShown: (count: number) => (count === 1 ? "Maybe:" : `${socialListWords.maybes}:`),
  takeOff: (name: string) => `Take off ${name}`,
  takeOffTitle: (name: string | undefined) => (name === undefined ? "Take them off the list?" : `Take ${name} off the list?`),
  takeOffConfirm: "Take off the list",
  takingOff: "Taking off…",
  picked: ({ name, place }: { name: string; place: number }) => `${name} picked, at place ${place}. Now tap where they go.`,
};

export function whatTakingOffDoes({ name, guest, over }: { name: string; guest: boolean; over: boolean }): string {
  const comesOff = `${name} comes off this week's list`;
  if (guest) return `${comesOff}.`;
  if (over) return `${comesOff}, with no reply. Replies are closed, so only a manager can put them back.`;
  return `${comesOff}, with no reply. They can reply again, and go to the end.`;
}

/** `gets` takes their place in the draw, or `loses` gives up theirs: at most one of the two. */
export function describeMove({
  name,
  up,
  place,
  plays,
  gets,
  loses,
}: {
  name: string;
  up: boolean;
  place: number;
  plays: boolean;
  gets?: string;
  loses?: string;
}): string {
  const where = `${name} moved ${up ? "up" : "down"} to place ${place}, ${plays ? "playing" : "waiting"}`;
  if (gets) return `${where}. ${gets} takes their place in the draw.`;
  if (loses) return `${where}, and takes ${loses}'s place in the draw.`;
  return `${where}.`;
}

/** As a row shows it, and the same in words for a screen reader. */
export const listRowWords = {
  noLevel: "No level",
  level: { shown: (level: number) => `L${level}`, said: (level: number) => `Level ${level}` },
  gender: { Female: { shown: "F", said: "Female" }, Male: { shown: "M", said: "Male" } },
  rating: { shown: (rating: number) => `R${rating}`, said: (rating: number) => `Rating ${rating}` },
  socialRating: {
    shown: ({ rating, games }: { rating: number; games: string }) => `here ${rating} (${games})`,
    said: ({ rating, games }: { rating: number; games: string }) => `Rating in this social ${rating} from ${games}`,
  },
  games: (count: number) => `${count} ${count === 1 ? "game" : "games"}`,
  singles: { shown: "singles", said: "happy to play singles" },
  place: ({ name, place }: { name: string; place: number }) => `${name}, place ${place}`,
  genderUnset: "Gender not set",
  waiting: "waiting",
};
