import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { formatDayWithYear } from "@/lib/dates";
import { WEEK_STATUS, courtName, describePlace, isOver, notEnoughIn, placeOf } from "@/lib/social";
import { hhmm } from "@/lib/times";

/**
 * The Player's next social on Home: the soonest week they've said In or Maybe to, open or under way, with their place
 * now, its note, and the way to the week's page. Once the draw's made, their place comes from it, and the card says
 * where and when they start: their first round's court, by its number at the Club, and time.
 */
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
    <Card title="Your next social" aria-label="Your next social" aside={<Badge tone={status.tone}>{status.label}</Badge>}>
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
          <p className="font-semibold break-words">
            {/* By its number at the Club: a game with no court now, the week having fewer since the draw, says none. */}
            First up{first.courtNumber === null || first.courtNumber === undefined ? "" : `: ${courtName(first.courtNumber)}`} at{" "}
            {hhmm(first.startTime)}.
          </p>
        )}
        {place.kind === "filling" && <p className="text-sm text-fg-muted">{notEnoughIn(week.singles, isOver(week.status))}</p>}
        {week.note && <p className="text-sm break-words whitespace-pre-line">{week.note}</p>}
        <div>
          <ButtonLink href={`/socials/${week.socialId}/weeks/${week.date}`} variant="secondary">
            See the week
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
