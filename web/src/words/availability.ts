import { notices } from "@/lib/writes/core";

export const availabilityNotices = notices("availability", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "One of your times is missing or ends before it starts. Fix it and try again.",
    },
    // A day the Stage no longer takes, or the Stage closed.
    changed: { title: "That didn't save", description: "Things moved while you were picking. Have a look and save again." },
  },
  done: { saved: "Got it! Your games now show the days that work for everyone." },
});

export const availabilityWords = {
  title: "Your availability",
  change: "Change",
  intro:
    "Which days could you play? Tick them and we'll use your usual times. If a day's different, just change it. Only you can see this.",
  none: "No days left to pick in this Stage.",
  empty: "None picked yet: tick the days you could play.",
  days: "Your days",
  save: "Save my days",
  defaultTime: "Usual",
  any: "any time",
  everyDay: (time: string) => `Every day ${time}`,
  from: "From",
  to: "To",
  fromFor: (day: string) => `${day}, from`,
  toFor: (day: string) => `${day}, to`,
  pick: "pick your times",
  backwards: "ends before it starts",
  problem: {
    "no-start": "Add a start time.",
    "no-end": "Add an end time.",
    order: "The end needs to be after the start.",
  },
  usual: "usual",
  changed: "changed",
  done: "Done",
  initials: ["M", "T", "W", "T", "F", "S", "S"],
  count: (count: number) => `Your days (${count})`,
  editDay: (day: string) => `Change ${day}`,
  doneDay: (day: string) => `Done with ${day}`,
};
