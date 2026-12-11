import { notices } from "@/lib/writes/core";

/** Things moved since the close screen loaded: a Score, or a Team waiting for a place. */
const changed = {
  title: "The Stage didn't close",
  description:
    "Things moved while you were looking: a score was entered or changed, or a Team waiting for a place went. Here's how it stands now. Check it and close again.",
};

/** Why a Stage didn't close, above the close screen, by the API's type. */
export const closeNotices = notices("close", {
  refused: {
    "standings-changed": changed,
    "league-changed": changed,
    "stage-queue-not-empty": { title: "A game still has no score", description: "Settle it below, then close the Stage." },
    // A doubles Team's partner leaves at this close: the Manager names the new one, takes it back, or withdraws.
    "partner-leaving": {
      title: "The Stage didn't close",
      description: "A team's partner leaves at this close. Name the new partner below, or take it back.",
    },
  },
});
