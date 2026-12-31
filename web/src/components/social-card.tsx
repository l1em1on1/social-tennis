import { courtCount } from "@/words/social-courts";
import { socialWords as words } from "@/words/socials";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDayWithYear } from "@/lib/dates";
import { WEEK_STATUS, describePlace, describeWhen, describeWhoFor, keptOutLabel, placeOf } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];

export function SocialCard({
  social,
  week,
}: {
  social: Schemas["ClubSocial"];
  week: Schemas["GetSocialSessionResponse"] | null;
}): ReactNode {
  const status = week ? WEEK_STATUS[week.status] : null;
  const toReply = week?.status === "Open" && week.yourPlayers.some((player) => !player.keptOutBy && !player.answer);
  const action = toReply ? words.reply : words.seeWeek;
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
              <ul aria-label={words.replies(social.name)} className="flex flex-col gap-1 text-sm">
                {week.yourPlayers.map((player) => {
                  const answer = player.answer ?? null;
                  const badge =
                    player.keptOutBy && answer === null
                      ? { label: keptOutLabel({ limit: player.keptOutBy, gender: social.gender }), tone: "neutral" as const }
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
          <p className="text-sm text-fg-muted">{words.noWeeks}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {week && (
            <ButtonLink
              href={`/socials/${social.id}/weeks/${week.date}`}
              aria-label={words.weekLink({ action, name: social.name, date: formatDayWithYear(week.date) })}
            >
              {action}
            </ButtonLink>
          )}
          <ButtonLink href={`/socials/${social.id}`} variant={week ? "ghost" : "secondary"} aria-label={words.allWeeksLink(social.name)}>
            {words.allWeeks}
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
