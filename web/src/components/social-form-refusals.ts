import { SOCIAL_ENDED, THINGS_MOVED } from "@/lib/social";

/** Why a Social's form didn't save (#15), by the API's 409 type. */
const REFUSALS: Readonly<Record<string, string>> = {
  "social-ended": SOCIAL_ENDED,
  "session-started": "This week has started, so it stays as it is now.",
};

/**
 * A refusal of a change to a Social's settings, or a week's, in words (#288, ADR-0042): on top of the form, which keeps
 * what was typed, so it isn't a notice in the URL. Beside `SocialForm`, which imports the actions that say it.
 */
export const socialFormRefusal = (type: string | undefined) =>
  type !== undefined && Object.hasOwn(REFUSALS, type) ? REFUSALS[type] : THINGS_MOVED;
