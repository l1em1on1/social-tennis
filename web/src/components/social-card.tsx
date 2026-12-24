import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDayWithYear } from "@/lib/dates";
import { WEEK_STATUS, courtCount, describePlace, describeWhen, describeWhoFor, keptOutLabel, placeOf } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];

/**
 * A Social on the members' Socials tab: when it's played and who it's for, then its next week, with each of the
 * member's Players' replies and places (from its draw, once there is one), or the limit that keeps one out. "Reply"
 * while the week is open and one of them hasn't replied yet and isn't kept out; otherwise "See the week". Its other
 * weeks, past ones too, are on its own page.
 */
export function SocialCard({
  social,
  week,
}: {
  social: Schemas["ClubSocial"];
  week: Schemas["GetSocialSessionResponse"] | null;
}): ReactNode {
  const status = week ? WEEK_STATUS[week.status] : null;
  const toReply = week?.status === "Open" && week.yourPlayers.some((player) => !player.keptOutBy && !player.answer);
  return (
    <Card title={social.name} aria-label={social.name} aside={status && <Badge tone={status.tone}>{status.label}</Badge>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">
          <Phrases>{`${describeWhen(social.weekday, social.startTime, social.endTime)} · ${describeWhoFor(social, "member")}`}</Phrases>
        </p>
        {week ? (
          <div className="flex flex-col gap-2">
            <div className="text-sm">
              <p className="font-semibold">{formatDayWithYear(week.date)}</p>
              <p className="text-fg-muted">
                <Phrases>{`${hhmm(week.startTime)}–${hhmm(week.endTime)} · ${courtCount(week.courts.length)}`}</Phrases>
              </p>
              {week.note && <p className="mt-1 break-words whitespace-pre-line">{week.note}</p>}
            </div>
            {week.yourPlayers.length > 0 && (
              <ul aria-label={`Your replies to ${social.name}`} className="flex flex-col gap-1 text-sm">
                {week.yourPlayers.map((player) => {
                  const answer = player.answer ?? null;
                  const badge =
                    player.keptOutBy && answer === null
                      ? { label: keptOutLabel(player.keptOutBy, social.gender), tone: "neutral" as const }
                      : describePlace(placeOf(week, { ...player, answer }), week.status);
                  return (
                    <li key={player.playerId} className="flex min-h-8 flex-wrap items-center justify-between gap-x-2">
                      <span className="min-w-0 break-words">{player.name}</span>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-sm text-fg-muted">No weeks to come.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {week && (
            <ButtonLink
              href={`/socials/${social.id}/weeks/${week.date}`}
              aria-label={`${toReply ? "Reply" : "See the week"}: ${social.name}, ${formatDayWithYear(week.date)}`}
            >
              {toReply ? "Reply" : "See the week"}
            </ButtonLink>
          )}
          <ButtonLink href={`/socials/${social.id}`} variant={week ? "ghost" : "secondary"} aria-label={`All its weeks: ${social.name}`}>
            All its weeks
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
