import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { SubmitButton } from "@/components/ui/submit-button";
import { joinCoachingWeek, leaveCoachingWeek } from "@/lib/actions/coaching";
import { placesLeft, type Coach, type MemberClubCoaching, type MemberSession, type MemberWeek } from "@/lib/coaching";
import { formatShortDay } from "@/lib/dates";
import { audienceWords, coachingWords as words } from "@/words/coaching";

interface YourPlayer {
  id: string;
  name: string;
}

/** `named` where they've more than one Player in the Club. */
function YourAnswer({
  clubId,
  sessionId,
  week,
  player,
  named,
  full,
  main,
}: {
  clubId: string;
  sessionId: string;
  week: MemberWeek;
  player: YourPlayer;
  named: boolean;
  full: boolean;
  /** The one a card's button is for: at most one stands out. */
  main: boolean;
}): ReactNode {
  const isIn = week.yourPlayersIn.includes(player.id);
  if (!isIn && (full || week.cancelled || week.started)) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {isIn && <Badge tone="success">{named ? words.player.in(player.name) : words.you.in}</Badge>}
      {!week.started && (
        <form action={isIn ? leaveCoachingWeek : joinCoachingWeek}>
          <HiddenFields fields={{ clubId, sessionId, date: week.date, playerId: player.id }} />
          <SubmitButton variant={isIn ? "ghost" : main ? "primary" : "secondary"} pendingLabel={words.pending}>
            {isIn ? words.leave : named ? words.player.join(player.name) : words.you.join}
            <span className="sr-only">
              {isIn && named && words.player.forWhom(player.name)}
              {words.onDay(week.date)}
            </span>
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

function Week({
  clubId,
  session,
  week,
  players,
  hasCoach,
  next = false,
}: {
  clubId: string;
  session: MemberSession;
  week: MemberWeek;
  players: YourPlayer[];
  hasCoach: boolean;
  next?: boolean;
}): ReactNode {
  const left = placesLeft(session.places, week.playersIn);
  const full = left === 0;
  const open = !week.cancelled && !week.started;
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{formatShortDay(week.date)}</span>
        {week.cancelled ? (
          <Badge tone="warning">{words.off}</Badge>
        ) : (
          <span className="text-sm text-fg-muted">{words.howMany(week.playersIn, left)}</span>
        )}
        {week.started && !week.cancelled && <Badge>{words.started}</Badge>}
      </div>
      {players.map((player) => (
        <YourAnswer
          key={player.id}
          clubId={clubId}
          sessionId={session.id}
          week={week}
          player={player}
          named={players.length > 1}
          full={full}
          main={next && players.length === 1}
        />
      ))}
      {open && full && week.yourPlayersIn.length < players.length && (
        <p className="text-sm text-fg-muted">{hasCoach ? words.fullAskCoach : words.full}</p>
      )}
    </li>
  );
}

function SessionCard({
  clubId,
  session,
  players,
  hasCoach,
}: {
  clubId: string;
  session: MemberSession;
  players: YourPlayer[];
  hasCoach: boolean;
}): ReactNode {
  const [next, ...later] = session.weeks;
  const row = (week: MemberWeek): ReactNode => (
    <Week key={week.date} clubId={clubId} session={session} week={week} players={players} hasCoach={hasCoach} />
  );
  return (
    <Card title={session.name} aria-label={session.name} aside={<Badge tone="accent">{audienceWords[session.audience]}</Badge>}>
      <div className="flex flex-col gap-3">
        <p className="font-medium">{words.when(session.weekday, session.startTime, session.endTime)}</p>
        {session.note && <p className="text-sm break-words whitespace-pre-line">{session.note}</p>}
        <ul aria-label={words.weeks(session.name)}>
          {next && <Week clubId={clubId} session={session} week={next} players={players} hasCoach={hasCoach} next />}
        </ul>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-accent underline">{words.laterWeeks}</summary>
          <ul className="divide-y divide-border pt-2">{later.map(row)}</ul>
        </details>
      </div>
    </Card>
  );
}

function CoachesCard({ coaches }: { coaches: Coach[] }): ReactNode {
  return (
    <Card title={words.coaches.title}>
      <ul className="divide-y divide-border">
        {coaches.map((coach) => (
          <li key={coach.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <span className="font-medium break-words">{coach.name}</span>
            {coach.about && <span className="text-sm break-words whitespace-pre-line">{coach.about}</span>}
            <a
              href={`mailto:${coach.email}`}
              aria-label={`${words.coaches.email(coach.name)}: ${coach.email}`}
              className="inline-flex min-h-11 items-center self-start font-medium break-all text-accent underline"
            >
              {coach.email}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function CoachingAtClub({ club, players }: { club: MemberClubCoaching; players: YourPlayer[] }): ReactNode {
  const headingId = `club-${club.id}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
      <h2 id={headingId} className="text-base font-semibold break-words md:col-span-2">
        {club.name}
      </h2>
      {club.sessions.length === 0 && <p className="text-sm text-fg-muted">{words.noSessions}</p>}
      {club.sessions.map((session) => (
        <SessionCard key={session.id} clubId={club.id} session={session} players={players} hasCoach={club.coaches.length > 0} />
      ))}
      {club.coaches.length > 0 && <CoachesCard coaches={club.coaches} />}
    </section>
  );
}
