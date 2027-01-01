import { socialWeekWords as words } from "@/words/social-week";
import type { ReactNode } from "react";
import { CourtList } from "@/components/court-list";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Note } from "@/components/ui/note";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, describeFormat, describeSingles, roundsIn } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Week = components["schemas"]["SocialSessionSummary"];

export function WeekDetails({ week }: { week: Week }): ReactNode {
  const rounds = roundsIn(week.startTime, week.endTime, week.roundMinutes);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">{words.times}</dt>
        <dd>{words.schedule({ start: hhmm(week.startTime), end: hhmm(week.endTime), rounds, minutes: week.roundMinutes })}</dd>
        <dt className="text-fg-muted">{words.courts}</dt>
        <dd>
          <CourtList courts={week.courts} />
        </dd>
        <dt className="text-fg-muted">{words.draw}</dt>
        <dd>{describeFormat(week.format, week.riverStart)}</dd>
        <dt className="text-fg-muted">{words.singles}</dt>
        <dd>{describeSingles(week.singles)}</dd>
        <dt className="text-fg-muted">{words.scores}</dt>
        <dd>{week.keepScores ? words.kept : words.notKept}</dd>
      </dl>
      {week.changed && <p className="text-sm">{words.changed}</p>}
    </div>
  );
}

export function WeekNote({ note }: { note: string }): ReactNode {
  return (
    <Note compact>
      <p className="font-semibold">{words.note}</p>
      <p className="whitespace-pre-line">{note}</p>
    </Note>
  );
}

/** Its managers read the week on a line of its own (`SocialWeekSummary`). */
export function SocialWeekCard({ week, className }: { week: Week; className?: string }): ReactNode {
  const status = WEEK_STATUS[week.status];
  return (
    <Card title={words.title} aside={<Badge tone={status.tone}>{status.label}</Badge>} className={className}>
      <div className="flex flex-col gap-3">
        <WeekDetails week={week} />
        {week.note && <WeekNote note={week.note} />}
      </div>
    </Card>
  );
}
