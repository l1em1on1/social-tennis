import type { ReactNode } from "react";
import { AnswerButtons } from "@/components/answer-buttons";
import { FollowPlayers } from "@/components/follow-players";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { followCoaching } from "@/lib/actions/follows";
import { replyToCoachingWeek } from "@/lib/actions/coaching";
import {
  ANSWER_TONES,
  answerOf,
  placesLeft,
  type Coach,
  type MemberClubCoaching,
  type MemberSession,
  type MemberWeek,
} from "@/lib/coaching";
import { describeLevels } from "@/lib/club";
import { formatShortDay } from "@/lib/dates";
import { SOCIAL_ANSWERS } from "@/lib/social";
import { audienceWords, coachingWords as words } from "@/words/coaching";
import { followWords } from "@/words/follow";

interface YourPlayer {
  id: string;
  name: string;
}

/** `named` where they've more than one Player in the Club; not `fits`, their level isn't one it's for any more. */
function YourReply({
  clubId,
  sessionId,
  week,
  player,
  named,
  fits,
  full,
}: {
  clubId: string;
  sessionId: string;
  week: MemberWeek;
  player: YourPlayer;
  named: boolean;
  fits: boolean;
  full: boolean;
}): ReactNode {
  const answer = answerOf(week, player.id);
  const open = !week.cancelled && !week.started;
  const who = named ? words.player(player.name) : words.you;
  if (!open) {
    return (
      (answer === "In" || answer === "Maybe") && (
        <div>
          <Badge tone={ANSWER_TONES[answer]}>{who.said[answer]}</Badge>
        </div>
      )
    );
  }
  const offered = SOCIAL_ANSWERS.filter((option) => option === answer || option === "Out" || (fits && !(full && option === "In")));
  return (
    <form action={replyToCoachingWeek}>
      <HiddenFields fields={{ clubId, sessionId, date: week.date, playerId: player.id }} />
      <AnswerButtons
        question={
          <>
            {who.coming}
            <span className="sr-only">{words.onDay(week.date)}</span>
          </>
        }
        answers={offered}
        current={answer}
      />
    </form>
  );
}

function Week({
  clubId,
  session,
  week,
  players,
  hasCoach,
}: {
  clubId: string;
  session: MemberSession;
  week: MemberWeek;
  players: YourPlayer[];
  hasCoach: boolean;
}): ReactNode {
  const left = placesLeft(session.places, week.playersIn);
  const full = left === 0;
  const open = !week.cancelled && !week.started;
  const fits = (player: YourPlayer): boolean => session.yourPlayerIds.includes(player.id);
  const stillComing = (player: YourPlayer): boolean => ["In", "Maybe"].includes(answerOf(week, player.id) ?? "");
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
      {players
        .filter((player) => fits(player) || stillComing(player))
        .map((player) => (
          <YourReply
            key={player.id}
            clubId={clubId}
            sessionId={session.id}
            week={week}
            player={player}
            named={players.length > 1}
            fits={fits(player)}
            full={full}
          />
        ))}
      {open && full && players.some((player) => fits(player) && answerOf(week, player.id) !== "In") && (
        <p className="text-sm text-fg-muted">{hasCoach ? words.fullAskCoach : words.full}</p>
      )}
    </li>
  );
}

function Replies({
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
    <>
      <ul aria-label={words.weeks(session.name)}>{next && row(next)}</ul>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-accent underline">{words.laterWeeks}</summary>
        <ul className="divide-y divide-border pt-2">{later.map(row)}</ul>
      </details>
    </>
  );
}

/** For a session that takes no replies: the only news a week has. */
function WeeksOff({ session }: { session: MemberSession }): ReactNode {
  const off = session.weeks.filter((week) => week.cancelled);
  return (
    off.length > 0 && (
      <ul aria-label={words.weeks(session.name)} className="flex flex-col gap-2">
        {off.map((week) => (
          <li key={week.date} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium">{formatShortDay(week.date)}</span>
            <Badge tone="warning">{words.off}</Badge>
          </li>
        ))}
      </ul>
    )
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
  const levels = describeLevels(session);
  const follows = players
    .map(({ id, name }) => ({ playerId: id, name, following: session.followingPlayerIds.includes(id) }))
    .filter(({ playerId, following }) => following || session.yourPlayerIds.includes(playerId));
  return (
    <Card title={session.name} aria-label={session.name} aside={<Badge tone="accent">{audienceWords[session.audience]}</Badge>}>
      <div className="flex flex-col gap-3">
        <div>
          <p className="font-medium">{words.when(session.weekday, session.startTime, session.endTime)}</p>
          {levels && <p className="text-sm text-fg-muted">{levels}</p>}
        </div>
        {session.note && <p className="text-sm break-words whitespace-pre-line">{session.note}</p>}
        {session.takesReplies ? (
          <>
            <Replies clubId={clubId} session={session} players={players} hasCoach={hasCoach} />
            {follows.length > 0 && (
              <section aria-label={followWords.title} className="border-t border-border pt-3">
                <FollowPlayers
                  players={follows}
                  named={players.length > 1}
                  hint={followWords.hint.coaching}
                  fields={{ clubId, sessionId: session.id }}
                  action={followCoaching}
                />
              </section>
            )}
          </>
        ) : (
          <WeeksOff session={session} />
        )}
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
