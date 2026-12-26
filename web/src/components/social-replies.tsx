"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Checkbox } from "@/components/ui/field";
import { replyToSocialWeek } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import {
  REPLIES_CLOSED,
  SOCIAL_ANSWERS,
  describeKeptOut,
  describePlace,
  keptOutLabel,
  isOver,
  notEnoughIn,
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

/**
 * The answers share a form, so a tap sends its answer with the singles tick.
 */
function AnswerButton({ answer, current }: { answer: SocialAnswer; current: boolean }): ReactNode {
  return (
    <SubmitButton name="answer" value={answer} variant={current ? "primary" : "secondary"} className="px-2">
      {answer}
      {current && <span className="sr-only"> (your reply now)</span>}
    </SubmitButton>
  );
}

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
    kept && answer === null ? { label: keptOutLabel(kept, limits.gender), tone: "neutral" as const } : describePlace(place, status);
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
        <p className="text-sm text-fg-muted">{notEnoughIn(singles, isOver(status))}</p>
      )}
      {kept && (
        <p className="text-sm">
          {describeKeptOut(kept, limits)}
          {canDropOut && " If you drop out, only a manager can put you back."}
        </p>
      )}

      {open && answers.length > 0 && (
        <form action={replyToSocialWeek} className="flex flex-col gap-3">
          <ReplyFields socialId={socialId} date={date} playerId={player.playerId} />
          {singles === "Allowed" && (
            <Checkbox
              name="happyToPlaySingles"
              defaultChecked={player.happyToPlaySingles}
              label="Happy to play singles"
              hint="Two left over get a singles court if two or more tick this. Everyone who ticked takes turns on it. It saves with your In or Maybe."
            />
          )}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Are you coming?</legend>
            <div className={cx("grid gap-2", answers.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
              {answers.map((option) => (
                <AnswerButton key={option} answer={option} current={answer === option} />
              ))}
            </div>
          </fieldset>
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
  const closed = ended ? "This social has ended, so replies are closed." : status === "Open" ? null : REPLIES_CLOSED[status];
  return (
    <Card title={players.length === 1 ? "Your reply" : "Your replies"}>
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
