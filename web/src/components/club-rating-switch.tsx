import { SubmitButton } from "@/components/ui/submit-button";
import { setClubRatingSwitch } from "@/lib/actions";

/**
 * A Club's switch, on its page for its managers: whether its Social draws and its League starts' suggested order read
 * the ratings its managers give, or those worked out from results each night (ADR-0044). Off for every Club until its
 * managers trust what they see beside the ratings they give.
 */
export function ClubRatingSwitch({ clubId, usesWorkedOutRating }: { clubId: string; usesWorkedOutRating: boolean }) {
  return (
    <section aria-labelledby="ratings" className="flex flex-col gap-2">
      <h3 id="ratings" className="font-semibold">
        Ratings
      </h3>
      {usesWorkedOutRating ? (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts use the ratings we work out from results each night. Anyone without one
          yet counts from their level, and you give a guest a level, not a rating.
        </p>
      ) : (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts use the ratings you give members. We also work one out from their
          results each night, starting at their level, and show it beside yours under See the members. Switch once it looks right.
        </p>
      )}
      <form action={setClubRatingSwitch}>
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="usesWorkedOutRating" value={String(!usesWorkedOutRating)} />
        <SubmitButton variant="secondary" pendingLabel="Switching…">
          {usesWorkedOutRating ? "Use the ratings you give" : "Use ratings from results"}
        </SubmitButton>
      </form>
    </section>
  );
}
