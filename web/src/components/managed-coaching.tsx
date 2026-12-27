import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { coachHref, coachingSessionHref, manageCoachingHref, placesLeft, type Coach, type ManagedSession } from "@/lib/coaching";
import { describeLevels } from "@/lib/club";
import { audienceWords, coachingWords, manageCoachingWords as words } from "@/words/coaching";

export function CoachingTimetable({ clubId, sessions }: { clubId: string; sessions: ManagedSession[] }): ReactNode {
  return (
    <Card title={words.timetable.title}>
      <div className="flex flex-col gap-3">
        {sessions.length === 0 ? (
          <p className="text-sm text-fg-muted">{words.timetable.none}</p>
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((session) => {
              const [next] = session.weeks;
              const levels = describeLevels(session);
              return (
                <LinkRow
                  key={session.id}
                  href={coachingSessionHref(clubId, session.id)}
                  title={session.name}
                  aside={<Badge>{audienceWords[session.audience]}</Badge>}
                >
                  <p>{coachingWords.when(session.weekday, session.startTime, session.endTime)}</p>
                  {levels && <p>{levels}</p>}
                  {next && (
                    <p>
                      {next.cancelled
                        ? words.nextOff(next.date)
                        : !session.takesReplies
                          ? words.nextDay(next.date)
                          : words.next(
                              next.date,
                              coachingWords.howMany(next.players.length, placesLeft(session.places, next.players.length)),
                            )}
                    </p>
                  )}
                </LinkRow>
              );
            })}
          </ul>
        )}
        <ButtonLink href={`${manageCoachingHref(clubId)}/sessions/new`} variant="secondary">
          {words.timetable.add}
        </ButtonLink>
      </div>
    </Card>
  );
}

export function ManagedCoaches({ clubId, coaches }: { clubId: string; coaches: Coach[] }): ReactNode {
  return (
    <Card title={words.coaches.title}>
      <div className="flex flex-col gap-3">
        {coaches.length === 0 ? (
          <p className="text-sm text-fg-muted">{words.coaches.none}</p>
        ) : (
          <ul className="divide-y divide-border">
            {coaches.map((coach) => (
              <LinkRow key={coach.id} href={coachHref(clubId, coach.id)} title={coach.name}>
                <p className="break-all">{coach.email}</p>
              </LinkRow>
            ))}
          </ul>
        )}
        <ButtonLink href={`${manageCoachingHref(clubId)}/coaches/new`} variant="secondary">
          {words.coaches.add}
        </ButtonLink>
      </div>
    </Card>
  );
}
