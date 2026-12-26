import { notices } from "@/lib/writes/core";

const changed = {
  title: "The Stage didn't close",
  description:
    "Things moved while you were looking, like a score coming in, a team moving to another division, or a team waiting for a place going. Here's how it stands now. Check it and close again.",
};

export const closeNotices = notices("close", {
  refused: {
    "standings-changed": changed,
    "league-changed": changed,
    "stage-queue-not-empty": { title: "A game still needs settling", description: "Settle it below, then close the Stage." },
    // A doubles Team's partner leaves at this close: the Manager names the new one, takes it back, or withdraws.
    "partner-leaving": {
      title: "The Stage didn't close",
      description: "A team's partner leaves at this close. Name the new partner below, or take it back.",
    },
  },
});
