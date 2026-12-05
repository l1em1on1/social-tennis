import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/league";
import { WEEK_STATUS, courtCount, describeWhen, describeWhoFor, playingCourts } from "@/lib/social";

type ClubSocial = components["schemas"]["ClubSocial"];

/**
 * A Club's Socials on Manage (#15): those the caller runs, each opening its own page, and "New social" for whoever
 * may create one there. A Club's managers run every Social; a Social manager the ones they created or were given.
 * Ended ones stay listed, last.
 */
export function ClubSocials({ club }: { club: { id: string; canManage: boolean; canCreateSocials: boolean; socials: ClubSocial[] } }) {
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
              <li key={social.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/manage/socials/${social.id}`} className="min-w-0 font-medium break-words text-accent underline">
                    {social.name}
                  </Link>
                  {social.endedAt ? (
                    <Badge>Ended</Badge>
                  ) : (
                    next && <Badge tone={WEEK_STATUS[next.status].tone}>{WEEK_STATUS[next.status].label}</Badge>
                  )}
                </div>
                <p className="text-sm text-fg-muted">
                  {describeWhen(social.weekday, social.startTime, social.endTime)} · {describeWhoFor(social)}
                </p>
                {!social.endedAt && next && (
                  <p className="text-sm text-fg-muted">
                    Next: {formatDate(next.date)} · {courtCount(playingCourts(next.courts).length)}
                  </p>
                )}
              </li>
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
