import { notices } from "@/lib/writes/core";

/**
 * Why a Player on Profiles didn't save (#288, ADR-0042), above the list: adding one, or changing one's name and gender.
 * `lib/actions.ts` lands its writes here, and the page reads them, so a code can't be sent that has no words.
 */
export const playerNotices = notices("players", {
  refused: {
    name: {
      title: "That didn't save",
      description: "A name can't be blank, over 100 characters, or have a tab in it. Pick a gender from the list.",
    },
    // The login holds as many Players as one may add (#109); a Manager can still add more.
    "player-limit": {
      title: "That's as many players as you can add yourself",
      description: "Ask your club's manager to add anyone else.",
    },
  },
});
