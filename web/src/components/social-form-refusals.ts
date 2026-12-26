import { SOCIAL_ENDED } from "@/lib/social";
import { THINGS_MOVED } from "@/lib/writes/core";
import type { RefusalCode } from "@/lib/writes";

const REFUSALS = {
  "social-ended": SOCIAL_ENDED,
  "session-started": "This week has started, so it stays as it is now.",
} satisfies Partial<Record<RefusalCode, string>>;

/**
 * On top of the form, which keeps what was typed, so it isn't a notice in the
 * URL (ADR-0042). Beside `SocialForm`, which imports the actions that say it.
 */
export const socialFormRefusal = (type: string | undefined): string =>
  type !== undefined && Object.hasOwn(REFUSALS, type) ? REFUSALS[type as keyof typeof REFUSALS] : THINGS_MOVED;
