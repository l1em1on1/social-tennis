import { SOCIAL_ENDED } from "@/lib/social";
import { THINGS_MOVED } from "@/lib/writes/core";
import type { RefusalCode } from "@/lib/writes";

/** Why a Social's form didn't save, by the API's 409 type. */
const REFUSALS = {
  "social-ended": SOCIAL_ENDED,
  "session-started": "This week has started, so it stays as it is now.",
} satisfies Partial<Record<RefusalCode, string>>;

/**
 * A refusal of a change to a Social's settings, or a week's, in words (ADR-0042): on top of the form, which keeps
 * what was typed, so it isn't a notice in the URL. Beside `SocialForm`, which imports the actions that say it.
 */
export const socialFormRefusal = (type: string | undefined): string =>
  type !== undefined && Object.hasOwn(REFUSALS, type) ? REFUSALS[type as keyof typeof REFUSALS] : THINGS_MOVED;
