import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LinkRow } from "@/components/ui/link-row";
import { Section } from "@/components/ui/section";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, courtCount, describeWhen, describeWhoFor } from "@/lib/social";

type ClubSocial = components["schemas"]["ClubSocial"];

export function ClubSocials({
  club,
}: {
  club: { id: string; canManage: boolean; canCreateSocials: boolean; socials: ClubSocial[] };
}): ReactNode {
  const run = club.socials.filter((social) => social.canManage);
  return (
    <Section id={`socials-${club.id}`} title="Socials" count={run.length}>
      {run.length === 0 ? (
        <p className="text-sm text-fg-muted">{club.canManage ? "No socials yet." : "You don't run a social here yet."}</p>
      ) : (
        <ul className="divide-y divide-border">
          {run.map((social) => {
            const next = social.nextSession;
            return (
              <LinkRow
                key={social.id}
                href={`/manage/socials/${social.id}`}
                title={social.name}
                aside={
                  social.endedAt ? (
                    <Badge>Ended</Badge>
                  ) : (
                    next && <Badge tone={WEEK_STATUS[next.status].tone}>{WEEK_STATUS[next.status].label}</Badge>
                  )
                }
              >
                <p>
                  <Phrases>{`${describeWhen(social.weekday, social.startTime, social.endTime)} · ${describeWhoFor(social, "manager")}`}</Phrases>
                </p>
                {!social.endedAt && next && (
                  <p>
                    <Phrases>{`Next: ${formatDate(next.date)} · ${courtCount(next.courts.length)}`}</Phrases>
                  </p>
                )}
              </LinkRow>
            );
          })}
        </ul>
      )}
      {club.canCreateSocials && (
        <ButtonLink href={`/manage/socials/new?club=${club.id}`} variant="secondary">
          New social
        </ButtonLink>
      )}
    </Section>
  );
}
