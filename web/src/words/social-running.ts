import type { SocialWeekStatus } from "@/lib/social";
import { courtName } from "@/words/courts";
import { courtCount } from "@/words/social-courts";
import { socialDrawWords } from "@/words/social-draw";

const WHAT_NOW: Record<SocialWeekStatus, string> = {
  Upcoming: "It opens for replies when the week before it ends. Open it early to take replies and add to its list now.",
  Open: "It's taking replies until it starts. Sort the list, add to it or take anyone off below.",
  Started: "It's under way, so replies are closed. You can still sort the list, add to it or take anyone off below.",
  Ended: "It's been played.",
  Cancelled: "It's off. Its list stays as it was, and comes back with it.",
};

/** Under way with a draw, its names can still be swapped, as the list can still change. */
export function weekNow(status: SocialWeekStatus, ended: boolean, drawn: boolean): string {
  if (ended) return "The social has ended, so this week stays as it is.";
  return status === "Started" && drawn
    ? "It's under way, so replies are closed. You can still swap names in the draw, and change the list below."
    : WHAT_NOW[status];
}

export const socialRunningWords = {
  backToWeek: "Back to the week",
  editPage: "Change a week",
  editTitle: (date: string) => `Change ${date}`,
  usual: "The social's usual:",
  change: "Change",
  details: "Details",
  glance: "This week at a glance",
  open: "Open it early",
  opening: "Opening…",
  restore: "Bring it back",
  restoring: "Bringing it back…",
  edit: "Change this week",
  cancel: "Cancel this week",
  cancelTitle: "Cancel this week?",
  cancelHint:
    "It's off for everyone, and its list stays as it was, in case you bring it back. If it's the week taking replies, the next one opens once the last week played has ended.",
  cancelConfirm: "Cancel the week",
  cancelling: "Cancelling…",
  closed: ({ court, when }: { court: number; when: string }) => `Heads-up: ${courtName(court)} is closed ${when}.`,
  stillPlays: (courts: number) =>
    `This week still plays on ${courts === 1 ? "it, unless you pick another" : "them, unless you pick others"}.`,
  pickCourts: (courts: number) => (courts === 1 ? "Pick another court" : "Pick other courts"),
};

/** The week's counts, a pill each. */
export const weekPillWords = {
  courts: ({ courts, rounds }: { courts: number; rounds: number }) => `${courtCount(courts)} · ${socialDrawWords.rounds(rounds)}`,
  listed: (count: number) => `${count} on the list`,
  drawn: (count: number) => `${count} in the draw`,
  empty: (count: number) => `${count} empty`,
  waiting: (count: number) => `${count} waiting`,
  playing: ({ count, over }: { count: number; over: boolean }) => `${count} ${over ? "played" : "playing"}`,
};

export const callWords = {
  lately: "The call for players has gone out. Still short in a few hours? You can call again then.",
  title: "Call for players?",
  trigger: "Call for players",
  who: "We'll ask everyone this social is for who hasn't said In or Out.",
  drawn: "The draw's made, so whoever says In waits until you give them a place.",
  undrawn: "Whoever says In goes on the list, as usual.",
  asking: "Asking…",
  submit: "Ask them",
};
