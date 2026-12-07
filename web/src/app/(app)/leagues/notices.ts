import { notices } from "@/lib/writes/core";

const didntGoThrough = (description: string) => ({ title: "That request didn't go through", description });

/**
 * Why asking to join a League with a partner didn't go through (#6), above the Leagues page, by the API's type (#288,
 * ADR-0042). `askToJoinLeague` lands its refusals here, and the page reads them.
 */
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
  },
});
