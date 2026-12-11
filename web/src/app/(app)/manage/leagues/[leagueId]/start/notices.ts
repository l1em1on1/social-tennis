import { notices } from "@/lib/writes/core";

/** Why a League didn't start, above the Start screen. */
export const startNotices = notices("start", {
  refused: {
    // Someone was added, paired or removed since the screen proposed its ladder: it reloads with the new proposal.
    "league-changed": {
      title: "The league didn't start",
      description:
        "Things moved while you were looking: someone was added, paired or removed, so nothing started. Here's the ladder as it is now.",
    },
    invalid: { title: "That ladder didn't work", description: "Put at least two on the ladder, each once." },
  },
});
