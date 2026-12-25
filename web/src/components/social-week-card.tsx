import type { ReactNode } from "react";
import { CourtList } from "@/components/court-list";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Note } from "@/components/ui/note";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, describeFormat, describeSingles, roundsIn } from "@/lib/social";
import { hhmm } from "@/lib/times";

/** A week, its courts each with the closure it's in that day, for its managers. */
type Week = components["schemas"]["SocialSessionSummary"];

/**
 * A week's settings: its times and rounds, courts, draw, singles and scores, and whether it changed any of the
 * Social's for itself. Members read them on the week's card; its managers under "Change" on theirs.
 */
export function WeekDetails({ week }: { week: Week }): ReactNode {
  const rounds = roundsIn(week.startTime, week.endTime, week.roundMinutes);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">Times</dt>
        <dd>
          {hhmm(week.startTime)}–{hhmm(week.endTime)}, {rounds} {rounds === 1 ? "round" : "rounds"} of {week.roundMinutes} minutes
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

/** The managers' note for the week. */
export function WeekNote({ note }: { note: string }): ReactNode {
  return (
    <Note compact>
      <p className="font-semibold">Note</p>
      <p className="whitespace-pre-line">{note}</p>
    </Note>
  );
}

/**
 * One week of a Social on its members' page: its status, its settings (`WeekDetails`) and its note. Its managers read
 * the week on a line of its own (`SocialWeekSummary`).
 */
export function SocialWeekCard({ week }: { week: Week }): ReactNode {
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
