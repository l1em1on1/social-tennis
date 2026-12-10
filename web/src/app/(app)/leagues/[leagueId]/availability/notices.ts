import { notices } from "@/lib/writes/core";

/** What became of the days a Player picked (#9, #276), above the form (#288, ADR-0042). */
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
