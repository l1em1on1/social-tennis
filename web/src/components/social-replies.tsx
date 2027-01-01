"use client";

import { socialReplyWords as words, REPLIES_CLOSED, describeKeptOut, keptOutLabel, notEnoughIn } from "@/words/social-replies";
import type { ReactNode } from "react";
import { AnswerButtons } from "@/components/answer-buttons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/field";
import { replyToSocialWeek } from "@/lib/actions/social-weeks";
import type { components } from "@/lib/api/schema";
import {
  SOCIAL_ANSWERS,
  describePlace,
  isOver,
  placeOf,
  type SocialAnswer,
  type SocialCourt,
  type SocialDraw,
  type SocialGender,
  type SocialSingles,
  type SocialWeekStatus,
} from "@/lib/social";

type Schemas = components["schemas"];
type YourPlayer = Schemas["SocialSessionPlayer"];

function ReplyFields({ socialId, date, playerId }: { socialId: string; date: string; playerId: string }): ReactNode {
  return (
    <>
      <input type="hidden" name="socialId" value={socialId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="playerId" value={playerId} />
    </>
  );
}

/**
 * A Player a limit keeps out can't say In or Maybe. One who has an answer
 * already (a manager added them) may send it again, or drop out, and then only
 * a manager can put them back.
 */
function PlayerReply({
  player,
  socialId,
  date,
  open,
  status,
  singles,
  courts,
  list,
  draw,
  limits,
}: {
  player: YourPlayer;
  socialId: string;
  date: string;
  open: boolean;
  status: SocialWeekStatus;
  singles: SocialSingles;
  /** The list's places count those it plays on. */
  courts: readonly SocialCourt[];
  list: Schemas["SocialSessionList"];
  draw: SocialDraw | null;
  limits: { minLevel: number | null; maxLevel: number | null; gender: SocialGender | null };
}): ReactNode {
  const answer = player.answer ?? null;
  const kept = player.keptOutBy ?? null;
  const place = placeOf({ list, courts, draw }, { ...player, answer });
  const badge =
    kept && answer === null
      ? { label: keptOutLabel({ limit: kept, gender: limits.gender }), tone: "neutral" as const }
      : describePlace(place, status);
  const canDropOut = open && kept !== null && (answer === "In" || answer === "Maybe");
  // What they may say: all three, or, kept out, the answer they have and Out (the limits refuse a new In or Maybe).
  const answers: SocialAnswer[] = !kept ? SOCIAL_ANSWERS : canDropOut && answer ? [answer, "Out"] : [];
  const headingId = `reply-${player.playerId}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="min-w-0 font-semibold break-words">
          {player.name}
        </h3>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      {/* Only while it's on: a week played or off says so in the badge. */}
      {place.kind === "filling" && (status === "Open" || status === "Started") && (
        <p className="text-sm text-fg-muted">{notEnoughIn({ singles, over: isOver(status) })}</p>
      )}
      {kept && (
        <p className="text-sm">
          {describeKeptOut({ limit: kept, social: limits })}
          {canDropOut && words.drop}
        </p>
      )}

      {open && answers.length > 0 && (
        <form action={replyToSocialWeek} className="flex flex-col gap-3">
          <ReplyFields socialId={socialId} date={date} playerId={player.playerId} />
          {singles === "Allowed" && (
            <Checkbox name="happyToPlaySingles" defaultChecked={player.happyToPlaySingles} label={words.singles} hint={words.hint} />
          )}
          <AnswerButtons question={words.question} answers={answers} current={answer} />
        </form>
      )}
    </section>
  );
}

export function SocialReplies({
  socialId,
  date,
  status,
  ended,
  singles,
  courts,
  list,
  draw,
  limits,
  players,
}: {
  socialId: string;
  date: string;
  status: SocialWeekStatus;
  ended: boolean;
  singles: SocialSingles;
  /** The list's places count those it plays on. */
  courts: readonly SocialCourt[];
  list: Schemas["SocialSessionList"];
  /** Once it's made, it says who plays. */
  draw: SocialDraw | null;
  limits: { minLevel: number | null; maxLevel: number | null; gender: SocialGender | null };
  players: YourPlayer[];
}): ReactNode {
  const open = status === "Open" && !ended;
  const closed = ended ? words.ended : status === "Open" ? null : REPLIES_CLOSED[status];
  return (
    <Card title={words.title(players.length)}>
      {closed && <p className="mb-4 text-sm text-fg-muted">{closed}</p>}
      <div className="flex flex-col divide-y divide-border">
        {players.map((player) => (
          <PlayerReply
            key={player.playerId}
            player={player}
            socialId={socialId}
            date={date}
            open={open}
            status={status}
            singles={singles}
            courts={courts}
            list={list}
            draw={draw}
            limits={limits}
          />
        ))}
      </div>
    </Card>
  );
}
