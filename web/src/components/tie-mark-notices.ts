import { notices } from "@/lib/writes/core";

/**
 * Beside `TieMarkForm`, which imports `markTie`, so it can't hold them itself:
 * `lib/actions/leagues.ts` imports these (ADR-0042).
 */
export const tieNotices = notices("tie", {
  refused: {
    pick: { title: "That didn't save", description: "Pick who goes, then save again." },
    invalid: {
      title: "That didn't save",
      description: "Pick one of the players who are level, and not one already going the other way.",
    },
    changed: {
      title: "That didn't save",
      description: "Things moved while you were picking: the tie changed, or the Stage closed. Here's how it stands now.",
    },
  },
});
