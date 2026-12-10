import { notices } from "@/lib/writes/core";

/**
 * Why a correction or an override came back to the score form (#288, ADR-0042), above it: the Score changed while it
 * was open (ADR-0018), so it starts again from the new one. Any other refusal lands on the Match screen.
 */
export const scoreFormNotices = notices("score-form", {
  refused: {
    "score-changed": (
      <>
        <strong>Someone changed this score while you had it open.</strong> Here it is now: make your change again.
      </>
    ),
  },
});
