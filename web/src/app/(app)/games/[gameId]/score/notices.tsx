import { notices } from "@/lib/writes/core";

/**
 * The Score changed while the form was open (ADR-0018), so it starts again from
 * the new one. Any other refusal lands on the Match screen.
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
