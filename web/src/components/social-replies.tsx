"use client";

import { useFormStatus } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { replyToSocialWeek } from "@/lib/actions";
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
  type SocialGender,
  type SocialSingles,
  type SocialWeekStatus,
} from "@/lib/social";

type Schemas = components["schemas"];
type YourPlayer = Schemas["SocialSessionPlayer"];

/**
 * One answer's button. The three share a form, so a tap sends its answer with the singles tick; only the one tapped
 * shows it's working, from what the form is sending (react.dev, `useFormStatus`'s `data`), and all three wait.
 */
function AnswerButton({ answer, current }: { answer: SocialAnswer; current: boolean }) {
  const { pending, data } = useFormStatus();
  const sending = pending && data?.get("answer") === answer;
  return (
    <button
      type="submit"
      name="answer"
      value={answer}
      disabled={pending}
      aria-busy={sending || undefined}
      className={cx(buttonClasses(current ? "primary" : "secondary"), "px-2")}
    >
      {sending && <Spinner />}
      {answer}
      {current && <span className="sr-only"> (your reply now)</span>}
    </button>
  );
}

/** The fields every reply sends: the week, and whose reply it is. */
function ReplyFields({ socialId, date, playerId }: { socialId: string; date: string; playerId: string }) {
  return (
    <>
      <input type="hidden" name="socialId" value={socialId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="playerId" value={playerId} />
    </>
  );
}

/**
 * One of the member's Players on a week (#15): where they stand, and their reply while the week is open. A Player a
 * limit keeps out sees who the Social is for, and no In or Maybe; one who has an answer may still drop out, and then
 * only a manager can put them back (#330).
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
  limits,
}: {
  player: YourPlayer;
  socialId: string;
  date: string;
  open: boolean;
  status: SocialWeekStatus;
  singles: SocialSingles;
  courts: number | string;
  list: Schemas["SocialSessionList"];
  limits: { minLevel: number | string | null; maxLevel: number | string | null; gender: SocialGender | null };
}) {
  const answer = player.answer ?? null;
  const kept = player.keptOutBy ?? null;
  const place = placeOf(list, courts, { playerId: player.playerId, answer });
  const badge =
    kept && answer === null ? { label: keptOutLabel(kept, limits.gender), tone: "neutral" as const } : describePlace(place, status);
  const canDropOut = open && kept !== null && (answer === "In" || answer === "Maybe");
  const headingId = `reply-${player.playerId}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="min-w-0 font-semibold break-words">
          {player.name}
        </h3>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      {place.kind === "filling" && status !== "Ended" && <p className="text-sm text-fg-muted">{notEnoughIn(singles, isOver(status))}</p>}
      {kept && (
        <p className="text-sm">
          {describeKeptOut(kept, limits)}
          {canDropOut && " If you drop out, only a manager can put you back."}
        </p>
      )}

      {open && !kept && (
        <form action={replyToSocialWeek} className="flex flex-col gap-3">
          <ReplyFields socialId={socialId} date={date} playerId={player.playerId} />
          {singles === "Allowed" && (
            <label className="flex items-start gap-3 rounded-md border border-border p-3">
              <input
                type="checkbox"
                name="happyToPlaySingles"
                defaultChecked={player.happyToPlaySingles}
                className="mt-1 size-5 accent-[var(--color-accent)]"
              />
              <span>
                <span className="block font-medium">Happy to play singles</span>
                <span className="block text-sm text-fg-muted">
                  Two left over get a court of their own if both tick this. It saves with your In or Maybe.
                </span>
              </span>
            </label>
          )}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Are you coming?</legend>
            <div className="grid grid-cols-3 gap-2">
              {SOCIAL_ANSWERS.map((option) => (
                <AnswerButton key={option} answer={option} current={answer === option} />
              ))}
            </div>
          </fieldset>
        </form>
      )}

      {canDropOut && (
        <form action={replyToSocialWeek}>
          <ReplyFields socialId={socialId} date={date} playerId={player.playerId} />
          <AnswerButton answer="Out" current={false} />
        </form>
      )}
    </section>
  );
}

/**
 * The member's replies to a week (#15), one for each of their Players in the Club: In, Maybe or Out, the singles tick
 * where singles are allowed, and where each stands now ("You're playing", "Waiting: 3rd", "Maybe"). Replies are taken
 * while the week is open, until it starts; otherwise it says why not, and each Player's answer stays shown.
 */
export function SocialReplies({
  socialId,
  date,
  status,
  ended,
  singles,
  courts,
  list,
  limits,
  players,
}: {
  socialId: string;
  date: string;
  status: SocialWeekStatus;
  /** The Social has ended: nothing about its weeks changes. */
  ended: boolean;
  singles: SocialSingles;
  courts: number | string;
  list: Schemas["SocialSessionList"];
  /** Who the Social is for: its limits. */
  limits: { minLevel: number | string | null; maxLevel: number | string | null; gender: SocialGender | null };
  players: YourPlayer[];
}) {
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
            limits={limits}
          />
        ))}
      </div>
    </Card>
  );
}
