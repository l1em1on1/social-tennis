import { notices } from "@/lib/writes/core";

/** What became of a Player's usual week (#276), above the form (#288, ADR-0042). */
export const weekNotices = notices("week", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "One of your times is missing or ends before it starts. Fix it and try again.",
    },
  },
  done: { saved: "All set! Days you've picked will use these times, except any you changed." },
});
