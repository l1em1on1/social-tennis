import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { manageCoachingHref } from "@/lib/coaching";
import { manageCoachingWords as words } from "@/words/coaching";

export function ClubCoaching({ clubId }: { clubId: string }): ReactNode {
  return (
    <Section id="coaching" title={words.title}>
      <p className="text-sm text-fg-muted">{words.section.hint}</p>
      <ButtonLink href={manageCoachingHref(clubId)} variant="secondary">
        {words.section.manage}
      </ButtonLink>
    </Section>
  );
}
