import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, courtCount, describeWhen, describeWhoFor } from "@/lib/social";

type ClubSocial = components["schemas"]["ClubSocial"];

/**
 * A Club's Socials on Manage: those the caller runs, each opening its own page, and "New social" for whoever may
 * create one there. A Club's managers run every Social; a Social manager the ones they created or were given. Ended
 * ones stay listed, last.
 */
export function ClubSocials({
  club,
}: {
  club: { id: string; canManage: boolean; canCreateSocials: boolean; socials: ClubSocial[] };
}): ReactNode {
  const run = club.socials.filter((social) => social.canManage);
  return (
    <section aria-labelledby={`socials-${club.id}`} className="flex flex-col gap-2">
      <h3 id={`socials-${club.id}`} className="font-semibold">
        Socials ({run.length})
      </h3>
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
    </section>
  );
}
