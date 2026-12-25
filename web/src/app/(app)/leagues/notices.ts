import { notices, type RefusedWords } from "@/lib/writes/core";

/** A refusal of a request to join a League. */
const didntGoThrough = (description: string): RefusedWords => ({ title: "That request didn't go through", description });

/** Why asking to join a League, mostly with a partner, didn't go through, above the Leagues page, by the API's type. */
export const joinNotices = notices("join", {
  refused: {
    "partner-in-a-team": didntGoThrough("That partner's got a partner in this league already. Pick someone else, or ask alone."),
    "partner-in-a-request": didntGoThrough(
      "That partner's in a request to join this league already, their own or someone else's. Once it's decided or taken back, try again.",
    ),
    "named-as-partner": didntGoThrough(
      "Someone's already asked to join this league with you. Take that back first if you'd rather ask yourself.",
    ),
    // The partner left the Club since the page loaded: the API answers 404.
    "partner-gone": didntGoThrough("That partner isn't a member of the club any more. Pick someone else."),
    // Its last Stage closed since the page loaded.
    "league-ended": didntGoThrough("That league has finished, so there's nothing left to join. Look out for the next one."),
  },
});
