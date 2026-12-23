import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { setClubRatingSwitch } from "@/lib/actions/clubs";

/**
 * A Club's switch, on its page for its managers: whether its Social draws and its League starts' suggested order go by
 * each member's level, or by the ratings worked out from results each night. Off for every Club until its
 * managers trust what they see on the members' sheets.
 */
export function ClubRatingSwitch({ clubId, usesWorkedOutRating }: { clubId: string; usesWorkedOutRating: boolean }): ReactNode {
  return (
    <section aria-labelledby="ratings" className="flex flex-col gap-2">
      <h3 id="ratings" className="font-semibold">
        Ratings
      </h3>
      {usesWorkedOutRating ? (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts use the ratings we work out from results each night, starting at each
          member&apos;s level.
        </p>
      ) : (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts go by each member&apos;s level. We also work out a rating from their
          results each night, shown on each member&apos;s sheet under Members. Switch once it looks right.
        </p>
      )}
      <form action={setClubRatingSwitch}>
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="usesWorkedOutRating" value={String(!usesWorkedOutRating)} />
        <SubmitButton variant="secondary" pendingLabel="Switching…">
          {usesWorkedOutRating ? "Go by levels" : "Use ratings from results"}
        </SubmitButton>
      </form>
    </section>
  );
}
