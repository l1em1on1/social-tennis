import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ANSWER_TONES, COACHING, type NextCoaching } from "@/lib/coaching";
import { formatDayWithYear } from "@/lib/dates";
import { hhmm } from "@/lib/times";
import { coachingWords as words } from "@/words/coaching";

export function NextCoachingCard({ clubName, session, week, answer }: NextCoaching): ReactNode {
  return (
    <Card title={words.next.title} aria-label={words.next.title} aside={week.started && <Badge>{words.started}</Badge>}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold break-words">{session.name}</p>
            <p className="text-sm text-fg-muted">
              {formatDayWithYear(week.date)}, {hhmm(session.startTime)}–{hhmm(session.endTime)}
            </p>
            <p className="text-sm break-words text-fg-muted">{clubName}</p>
          </div>
          <Badge tone={ANSWER_TONES[answer]}>{words.you.said[answer]}</Badge>
        </div>
        {session.note && <p className="text-sm break-words whitespace-pre-line">{session.note}</p>}
        <div>
          <ButtonLink href={COACHING} variant="secondary">
            {words.next.see}
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
