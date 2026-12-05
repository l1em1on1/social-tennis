import { CourtList } from "@/components/court-list";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, describeFormat, describeSingles, roundsIn } from "@/lib/social";
import { hhmm } from "@/lib/times";

/** A week, its courts each closed if it plays without it (#352). */
type Week = components["schemas"]["SocialSessionSummary"];

/**
 * A week's settings (#15): its times and rounds, courts, draw, singles and scores, and whether it changed any of the
 * Social's for itself. Members read them on the week's card; its managers under "Change" on theirs (#343).
 */
export function WeekDetails({ week }: { week: Week }) {
  const rounds = roundsIn(week.startTime, week.endTime, Number(week.roundMinutes));
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">Times</dt>
        <dd>
          {hhmm(week.startTime)}–{hhmm(week.endTime)}, {rounds} {rounds === 1 ? "round" : "rounds"} of {Number(week.roundMinutes)} minutes
        </dd>
        <dt className="text-fg-muted">Courts</dt>
        <dd>
          <CourtList courts={week.courts} />
        </dd>
        <dt className="text-fg-muted">Draw</dt>
        <dd>{describeFormat(week.format, week.riverStart)}</dd>
        <dt className="text-fg-muted">Singles</dt>
        <dd>{describeSingles(week.singles)}</dd>
        <dt className="text-fg-muted">Scores</dt>
        <dd>{week.keepScores ? "Kept" : "Not kept"}</dd>
      </dl>
      {week.changed && <p className="text-sm">This week has changed some of the social&apos;s settings for itself.</p>}
    </div>
  );
}

/** A week's note (#15), in a box of its own, as its managers wrote it. */
export function WeekNote({ note }: { note: string }) {
  return (
    <div className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm">
      <p className="font-semibold">Note</p>
      <p className="whitespace-pre-line">{note}</p>
    </div>
  );
}

/**
 * One week of a Social on its members' page (#15): its status, its settings (`WeekDetails`) and its note. Its managers
 * read the week on a line of its own (`SocialWeekSummary`, #343).
 */
export function SocialWeekCard({ week }: { week: Week }) {
  const status = WEEK_STATUS[week.status];
  return (
    <Card title="This week" aside={<Badge tone={status.tone}>{status.label}</Badge>}>
      <div className="flex flex-col gap-3">
        <WeekDetails week={week} />
        {week.note && <WeekNote note={week.note} />}
      </div>
    </Card>
  );
}
