import { TextLink } from "@/components/ui/text-link";
import { clubHref } from "@/lib/club";
import { clubRatingsWords } from "@/words/club-ratings";
import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Section } from "@/components/ui/section";
import { setClubRatingSwitch } from "@/lib/actions/clubs";

/**
 * Off for every Club until its managers trust what they see on the members'
 * sheets.
 */
export function ClubRatingSwitch({ clubId, usesWorkedOutRating }: { clubId: string; usesWorkedOutRating: boolean }): ReactNode {
  return (
    <Section id="ratings" title="Ratings">
      {usesWorkedOutRating ? (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts use the ratings we work out from results each night, starting at each
          member&apos;s level. A social can go by its own ratings instead, in its settings.
        </p>
      ) : (
        <p className="text-sm text-fg-muted">
          Social draws and the order we suggest when a league starts go by each member&apos;s level, unless a social goes by its own
          ratings. We also work out a rating from their results each night, shown on each member&apos;s sheet under Members. Switch once it
          looks right.
        </p>
      )}
      <TextLink href={`${clubHref(clubId)}/ratings`}>{clubRatingsWords.title}</TextLink>
      <form action={setClubRatingSwitch}>
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="usesWorkedOutRating" value={String(!usesWorkedOutRating)} />
        <SubmitButton variant="secondary" pendingLabel="Switching…">
          {usesWorkedOutRating ? "Go by levels" : "Use ratings from results"}
        </SubmitButton>
      </form>
    </Section>
  );
}
