import type { SocialGender, SocialLimit, SocialWeekStatus, SocialSingles } from "@/lib/social";
import { ordinal } from "@/words/ordinal";
export const socialReplyWords = {
  singles: "Happy to play singles",
  hint: "Two left over get a singles court if two or more tick this. Everyone who ticked takes turns on it. It saves with your In or Maybe.",
  question: "Are you coming?",
  ended: "This social has ended, so replies are closed.",
  drop: " If you drop out, only a manager can put you back.",
  off: "It's off",
  played: "You played",
  playing: "You're playing",
  missed: "Didn't get a place",
  filling: "You're in",
  maybe: "Maybe",
  out: "Out",
  yet: "No reply yet",
  none: "No reply",
  title: (count: number) => (count === 1 ? "Your reply" : "Your replies"),
  waiting: (line: number) => `Waiting: ${ordinal(line)}`,
};
/**
 * Too few in to fill a free court. "Yet" while the week can still change: not
 * once it's under way or played (`over`).
 */
export const notEnoughIn = ({ singles, over = false }: { singles: SocialSingles; over?: boolean }): string =>
  `Not enough in for a court${over ? "" : " yet"}: ${singles === "Only" ? "two" : "four"} make one.`;

type Limits = { minLevel: number | null; maxLevel: number | null; gender: SocialGender | null };

function forWhom(social: Limits): string {
  const { minLevel: min, maxLevel: max } = social;
  const levels = min === null || max === null ? null : min === max ? `level ${min}` : `levels ${min} to ${max}`;
  const gender = social.gender === "Female" ? "women" : social.gender === "Male" ? "men" : null;
  return gender && levels ? `${gender} at ${levels}` : (gender ?? levels ?? "anyone");
}

export function keptOutLabel({ limit, gender }: { limit: SocialLimit; gender: SocialGender | null }): string {
  if (limit === "NotInvited") return "Private";
  if (limit === "Gender") return gender === "Male" ? "For men" : "For women";
  return limit === "NoLevel" ? "Needs a level" : "Not your level";
}

export function describeKeptOut({ limit, social }: { limit: SocialLimit; social: Limits }): string {
  if (limit === "NotInvited") return "A private social, for invited members only. Its managers send the invitations.";
  const who = forWhom(social);
  return limit === "NoLevel"
    ? `This one's for ${who}, and you haven't got a level yet. A club manager sets levels.`
    : `This one's for ${who}.`;
}

export const REPLIES_CLOSED: Record<Exclude<SocialWeekStatus, "Open">, string> = {
  Upcoming: "It opens for replies when the week before it ends.",
  Started: "It's under way, so replies are closed.",
  Ended: "It's been played.",
  Cancelled: "It's off this week, so replies are closed.",
};
