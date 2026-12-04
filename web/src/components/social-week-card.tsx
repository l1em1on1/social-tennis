import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, describeCourts, describeFormat, describeSingles, roundsIn } from "@/lib/social";
import { hhmm } from "@/lib/times";

/**
 * One week of a Social on its page (#15): its status, times and rounds, courts, draw, singles and scores, whether it
 * changed any of the Social's settings for itself, and its note. Its managers' page puts what they can do with it now
 * below (`actions`); members see the week alone.
 */
export function SocialWeekCard({
  week,
  actions,
}: {
  /** The week, with its courts' names where the page has them (#120). */
  week: components["schemas"]["SocialSessionSummary"] & { courtNames?: string[] };
  /** What its managers can do with the week now (`SocialWeekActions`). */
  actions?: ReactNode;
}) {
  const status = WEEK_STATUS[week.status];
  const rounds = roundsIn(week.startTime, week.endTime, Number(week.roundMinutes));
  return (
    <Card title="This week" aside={<Badge tone={status.tone}>{status.label}</Badge>}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">Times</dt>
        <dd>
          {hhmm(week.startTime)}–{hhmm(week.endTime)}, {rounds} {rounds === 1 ? "round" : "rounds"} of {Number(week.roundMinutes)} minutes
        </dd>
        <dt className="text-fg-muted">Courts</dt>
        <dd>{describeCourts(week.courts, week.courtNames)}</dd>
        <dt className="text-fg-muted">Draw</dt>
        <dd>{describeFormat(week.format, week.riverStart)}</dd>
        <dt className="text-fg-muted">Singles</dt>
        <dd>{describeSingles(week.singles)}</dd>
        <dt className="text-fg-muted">Scores</dt>
        <dd>{week.keepScores ? "Kept" : "Not kept"}</dd>
      </dl>
      {week.changed && <p className="mt-3 text-sm">This week has changed some of the social&apos;s settings for itself.</p>}
      {week.note && (
        <div className="mt-3 rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
          <p className="font-semibold">Note</p>
          <p className="whitespace-pre-line">{week.note}</p>
        </div>
      )}
      {actions && <div className="mt-4">{actions}</div>}
    </Card>
  );
}
