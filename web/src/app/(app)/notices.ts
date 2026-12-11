import { notices } from "@/lib/writes/core";
import { playerNotices } from "./profiles/notices";

/** Why the name a new User gave didn't save, in the welcome card on Home and on a join link's page. */
export const welcomeNotices = notices("welcome", {
  refused: {
    name: { title: "That name didn't work", description: "Type a name of up to 100 characters, without tabs, then try again." },
    // `createPlayer` sends it from any name form. Only a login with no Player has the card, so here it's never seen:
    // the login holds Players by then, and the card has gone.
    "player-limit": playerNotices.words.refused["player-limit"],
  },
});
