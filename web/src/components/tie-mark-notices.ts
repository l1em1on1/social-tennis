import { notices } from "@/lib/writes/core";

/**
 * Why saying who goes up or down of the Players level on games (#14 part 3) didn't save (#288, ADR-0042), back where it
 * was said: the ladder, or a Game's Match screen. Beside `TieMarkForm`, which imports `markTie`, so it can't hold them
 * itself: `lib/actions.ts` imports these.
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
