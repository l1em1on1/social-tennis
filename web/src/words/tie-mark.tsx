import { notices } from "@/lib/writes/core";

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

type Tie = { direction: string; names: string };
type Mark = { direction: string; name: string; markedBy?: string | null };
export const tieWords = {
  up: "up",
  down: "down",
  saving: "Saving…",
  change: "Change",
  save: "Save",
  legend: ({ direction, division }: { direction: string; division: number }) => `Who goes ${direction} from Division ${division}?`,
  choose: ({ names, direction }: Tie) =>
    `${names} are level on games. Settle it between you, with a coin toss or however you like, and say who goes ${direction}.`,
  marked: ({ name, direction, markedBy }: Mark) => (
    <>
      {markedBy ?? "A player"} said <strong>{name}</strong> goes {direction}. Any of you can change it until the Stage closes; the manager
      can too, at the close.
    </>
  ),
  decided: ({ name, direction, markedBy }: Mark) => `${name} goes ${direction}: ${markedBy ?? "a player"} said so.`,
  waiting: ({ names, direction }: Tie) => `${names} are level on games: they'll say who goes ${direction}.`,
};
