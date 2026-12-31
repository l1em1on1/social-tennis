import { SOCIAL_ENDED } from "@/words/social-ended";
import { socialFormWords } from "@/words/social-form";
import { THINGS_MOVED } from "@/lib/writes/core";
import type { RefusalCode } from "@/lib/writes";

const REFUSALS = {
  "social-ended": SOCIAL_ENDED,
  "session-started": socialFormWords.weekStarted,
} satisfies Partial<Record<RefusalCode, string>>;

/**
 * On top of the form, which keeps what was typed, so it isn't a notice in the
 * URL (ADR-0042). Beside `SocialForm`, which imports the actions that say it.
 */
export const socialFormRefusal = (type: string | undefined): string =>
  type !== undefined && Object.hasOwn(REFUSALS, type) ? REFUSALS[type as keyof typeof REFUSALS] : THINGS_MOVED;
