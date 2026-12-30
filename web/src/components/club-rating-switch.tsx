import { manageWords } from "@/words/manage";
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
    <Section id="ratings" title={manageWords.ratings}>
      {usesWorkedOutRating ? (
        <p className="text-sm text-fg-muted">{manageWords.resultsHint}</p>
      ) : (
        <p className="text-sm text-fg-muted">{manageWords.levelsHint}</p>
      )}
      <TextLink href={`${clubHref(clubId)}/ratings`}>{clubRatingsWords.title}</TextLink>
      <form action={setClubRatingSwitch}>
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="usesWorkedOutRating" value={String(!usesWorkedOutRating)} />
        <SubmitButton variant="secondary" pendingLabel={manageWords.switching}>
          {usesWorkedOutRating ? manageWords.levels : manageWords.results}
        </SubmitButton>
      </form>
    </Section>
  );
}
