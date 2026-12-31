import { socialWords } from "@/words/socials";
import type { CoachingAudience } from "@/lib/coaching";
import { formatShortDay } from "@/lib/dates";
import { hhmm, type Weekday } from "@/lib/times";
import { notices, type RefusedWords } from "@/lib/writes/core";
import { didntSave } from "@/words/writes";

export const audienceWords: Record<CoachingAudience, string> = { Adults: "Adults", Juniors: "Juniors" };

const when = (weekday: Weekday, startTime: string, endTime: string): string => `${weekday}s, ${hhmm(startTime)}–${hhmm(endTime)}`;

const howMany = (coming: number, left: number | null): string =>
  left === null
    ? `${coming} coming`
    : left === 0
      ? `${coming} coming · Full`
      : `${coming} coming · ${left === 1 ? "1 place" : `${left} places`} left`;

export const coachingWords = {
  title: "Coaching",
  when,
  howMany,
  off: "Off",
  started: "On now",
  none: {
    title: "No coaching yet",
    description: "When your club adds coaching for you, the days, times and coaches show up here.",
  },
  link: { title: "Coaching", description: "Days and times for adults and juniors, and how to reach the coaches" },
  backToSocials: socialWords.back,
  noSessions: "No days or times for you just now. Ask the coach what's on.",
  weeks: (session: string) => `Weeks of ${session}`,
  laterWeeks: "Later weeks",
  full: "This one's full.",
  fullAskCoach: "This one's full. Email the coach in case a place comes up.",
  you: { coming: "Are you coming?", said: { In: "You're in", Maybe: "You're a maybe" } },
  player: (name: string) => ({ coming: `Is ${name} coming?`, said: { In: `${name} is in`, Maybe: `${name} is a maybe` } }),
  onDay: (date: string) => ` ${formatShortDay(date)}`,
  next: { title: "Your next coaching", see: "See coaching" },
  pending: "Saving…",
  coaches: { title: "Coaches", email: (name: string) => `Email ${name}` },
};

const sessionFields: Record<string, string> = {
  name: "Give it a name of up to 100 characters.",
  startTime: "Set the time it starts.",
  endTime: "It has to end after it starts, on the same day.",
  minLevel: "Pick both ends, or leave both at Any.",
  maxLevel: "This can't be below the first one.",
  places: "Set from 1 to 100 places, or leave it empty for no limit.",
  note: "Keep the note to 500 characters.",
};

const coachFields: Record<string, string> = {
  name: "Give a name of up to 100 characters.",
  email: "That email address didn't work. Check it for typos.",
  about: "Keep it to 500 characters.",
};

export const manageCoachingWords = {
  title: "Coaching",
  back: "Back to Manage",
  backToCoaching: "Back to Coaching",
  section: { hint: "The days, times and coaches members see, and who's coming.", manage: "Manage coaching" },
  timetable: { title: "Timetable", none: "No sessions yet.", add: "Add a session" },
  coaches: { title: "Coaches", none: "No coaches yet. Members see who to contact here.", add: "Add a coach" },
  next: (date: string, coming: string) => `Next: ${formatShortDay(date)} · ${coming}`,
  nextDay: (date: string) => `Next: ${formatShortDay(date)}`,
  nextOff: (date: string) => `Next: ${formatShortDay(date)} · Off`,
  session: {
    newTitle: "New session",
    intro: "It runs every week on its day. Members can say each week whether they're coming.",
    weeksTitle: "Who's coming",
    noReplies: { weeksTitle: "Weeks", hint: "Members can't reply to this one, but they'll see it if you call a week off." },
    nobody: "Nobody yet",
    maybes: (names: string) => `Maybe: ${names}`,
    callOff: "Call it off",
    bringBack: "Bring it back",
    onDay: (date: string) => ` on ${formatShortDay(date)}`,
    callOffHint: "Calling a week off tells anyone who's in or a maybe. You can bring it back later.",
    detailsTitle: "Details",
    remove: {
      word: "Remove",
      title: (name: string) => `Remove ${name}?`,
      hint: "It goes from the timetable for good.",
      submit: "Remove session",
    },
  },
  coach: {
    newTitle: "New coach",
    remove: {
      word: "Remove",
      title: (name: string) => `Remove ${name}?`,
      hint: "Members won't see their details any more.",
      submit: "Remove coach",
    },
  },
  form: {
    refusedTitle: "That didn't save",
    refused: "Fix the fields marked below and try again.",
    unknown: "Something in the form didn't look right. Reload and try again.",
    playersIn: "People are in, or a maybe, for a week still to come. Call those weeks off first so they know, then change the day.",
    save: "Save",
    pending: "Saving…",
    session: {
      name: { label: "Name", hint: "As members will see it, like Improvers or Mini Tennis." },
      audience: { label: "For" },
      weekday: { label: "Day" },
      startTime: { label: "Starts" },
      endTime: { label: "Ends" },
      levels: { noLevel: "Only players at those levels see it, so nobody without a level does." },
      takesReplies: { label: "Members can reply", hint: "They say In, Maybe or Out each week. Turn it off to just show the details." },
      places: { label: "Places (optional)", hint: "Leave it empty for no limit." },
      note: { label: "Note (optional)", hint: "Anything to know before they come: what it costs, or what to bring." },
      errors: sessionFields,
    },
    coach: {
      name: { label: "Name" },
      email: { label: "Contact email", hint: "Every member of the club sees it." },
      about: { label: "About them (optional)", hint: "A few words: who they coach, or when to get in touch." },
      errors: coachFields,
    },
  },
};

const notIn = (description: string): RefusedWords => ({ title: "That didn't go through", description });

export const coachingNotices = notices("coaching", {
  refused: {
    "week-full": notIn("Someone took the last place just before you."),
    "session-cancelled": notIn("That week's coaching is off."),
    "session-started": notIn("That one has started already."),
    "outside-levels": notIn("That one's for other levels now."),
    "no-level": notIn("That one's for some levels only, and this player hasn't got one yet. A club manager sets levels."),
    "replies-off": notIn("That one doesn't take replies any more."),
  },
});

export const manageCoachingNotices = notices("coaching", {
  refused: {
    "session-started": didntSave("That week has started already, so it can't change now."),
    "coaching-players-in": didntSave(
      "People are in, or a maybe, for a week still to come. Call those weeks off first so they know, then remove it.",
    ),
  },
  done: {
    saved: "All set! Members can see it now.",
    removed: "Done! It's gone.",
    "called-off": "Got it. That week is off, and anyone who was in or a maybe will hear.",
    "back-on": "It's back on, and anyone who's in or a maybe will hear.",
  },
});
