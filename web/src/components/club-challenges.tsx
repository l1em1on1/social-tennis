import type { ReactNode } from "react";
import { Section } from "@/components/ui/section";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextLink } from "@/components/ui/text-link";
import { setClubChallengeSwitch } from "@/lib/actions/clubs";
import { clubHref } from "@/lib/club";
import { challengeWords } from "@/words/challenges";
import { manageWords } from "@/words/manage";

export function ClubChallenges({ clubId, letsThemCount }: { clubId: string; letsThemCount: boolean }): ReactNode {
  const words = challengeWords.manage;
  return (
    <Section id="challenges" title={words.title}>
      <p className="text-sm text-fg-muted">{letsThemCount ? words.on : words.off}</p>
      <TextLink href={`${clubHref(clubId)}/challenges`}>{words.results}</TextLink>
      <form action={setClubChallengeSwitch}>
        <input type="hidden" name="clubId" value={clubId} />
        <input type="hidden" name="letsChallengesCount" value={String(!letsThemCount)} />
        <SubmitButton variant="secondary" pendingLabel={manageWords.switching}>
          {letsThemCount ? words.switchOff : words.switchOn}
        </SubmitButton>
      </form>
    </Section>
  );
}
