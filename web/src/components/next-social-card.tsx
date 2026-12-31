import { nextSocialWords, socialWords } from "@/words/socials";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { formatDayWithYear } from "@/lib/dates";
import { WEEK_STATUS, describePlace, isOver, notEnoughIn, placeOf } from "@/lib/social";
import { hhmm } from "@/lib/times";

/** Once the draw's made, their place comes from it. */
export function NextSocialCard({
  week,
  playerId,
}: {
  week: components["schemas"]["GetSocialSessionResponse"];
  playerId: string;
}): ReactNode {
  const player = week.yourPlayers.find((candidate) => candidate.playerId === playerId);
  if (!player) return null;
  const place = placeOf(week, { ...player, answer: player.answer ?? null });
  const { label, tone } = describePlace(place, week.status);
  const status = WEEK_STATUS[week.status];
  const first = place.kind === "playing" && week.status !== "Cancelled" ? player.rounds[0] : undefined;
  return (
    <Card title={nextSocialWords.title} aria-label={nextSocialWords.title} aside={<Badge tone={status.tone}>{status.label}</Badge>}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold break-words">{week.socialName}</p>
            <p className="text-sm text-fg-muted">
              {formatDayWithYear(week.date)}, {hhmm(week.startTime)}–{hhmm(week.endTime)}
            </p>
          </div>
          <Badge tone={tone}>{label}</Badge>
        </div>
        {first && (
          <p className="font-semibold break-words">{nextSocialWords.first({ court: first.courtNumber, time: hhmm(first.startTime) })}</p>
        )}
        {place.kind === "filling" && (
          <p className="text-sm text-fg-muted">{notEnoughIn({ singles: week.singles, over: isOver(week.status) })}</p>
        )}
        {week.note && <p className="text-sm break-words whitespace-pre-line">{week.note}</p>}
        <div>
          <ButtonLink href={`/socials/${week.socialId}/weeks/${week.date}`} variant="secondary">
            {socialWords.seeWeek}
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
