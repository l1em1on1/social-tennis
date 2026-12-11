import { notices } from "@/lib/writes/core";

/** Why a Player on Profiles didn't save, above the list: adding one, or changing one's name and gender. */
export const playerNotices = notices("players", {
  refused: {
    name: {
      title: "That didn't save",
      description: "A name can't be blank, over 100 characters, or have a tab in it. Pick a gender from the list.",
    },
    // The login holds as many Players as one may add; a Manager can still add more.
    "player-limit": {
      title: "That's as many players as you can add yourself",
      description: "Ask your club's manager to add anyone else.",
    },
  },
});
