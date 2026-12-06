import type { components } from "@/lib/api/schema";
import { formatDates } from "@/lib/league";
import { notices } from "@/lib/writes/core";

/**
 * What the League's Manager page says about a write sent back to it (#288, ADR-0042). `lib/actions.ts` lands its
 * writes here, and the page reads them, so a code can't be sent that has no words.
 */

/** Breaking up a Team (#6): why it didn't, above the cards. */
export const teamNotices = notices("teams", {
  refused: {
    "on-the-ladder": {
      title: "They're on the ladder",
      description:
        "Once the league has started, a team on its ladder stays together and in the league. To take it out, withdraw it: it leaves the ladder at the close, or someone you name takes its place (always, in Foursomes). If one of a doubles pair is leaving, tap Partner to swap in a new one instead.",
    },
    conflict: {
      title: "That didn't go through",
      description:
        "Someone else may have decided it first, or the player is no longer a member of the club. The lists below are up to date.",
    },
  },
});

/** The Stage as it is now, once the close moved it on. */
type Stage = NonNullable<components["schemas"]["GetLeagueLadderResponse"]["stage"]>;

/** Closing a Stage (#10): what it did, from the ladder as it is now. */
export const stageNotices = notices("stage", {
  done: {
    closed: ({ ended, stage }: { ended: boolean; stage: Stage }) =>
      ended
        ? "That's a wrap! The last Stage is closed, so the league's over."
        : `Done! Stage ${Number(stage.number) - 1} is closed, and Stage ${Number(stage.number)} runs ${formatDates(stage.startDate, stage.endDate)}.`,
  },
});
