"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { replyToSocialWeek } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import {
  REPLIES_CLOSED,
  SOCIAL_ANSWERS,
  SOCIAL_FORMATS,
  courtLabel,
  describeGame,
  describeKeptOut,
  describePlace,
  keptOutLabel,
  isOver,
  notEnoughIn,
  placeOf,
  type PlayerRound,
  type SocialAnswer,
  type SocialDraw,
  type SocialGender,
  type SocialSingles,
  type SocialWeekStatus,
} from "@/lib/social";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
type YourPlayer = Schemas["SocialSessionPlayer"];

/**
 * One answer's button. The answers share a form, so a tap sends its answer with the singles tick; `SubmitButton` shows
 * the one tapped working, by its `name` and `value`, and holds the others.
 */
function AnswerButton({ answer, current }: { answer: SocialAnswer; current: boolean }) {
  return (
    <SubmitButton name="answer" value={answer} variant={current ? "primary" : "secondary"} className="px-2">
      {answer}
      {current && <span className="sr-only"> (your reply now)</span>}
    </SubmitButton>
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
 * A Player's rounds in the week's draw (#16): each round's time and court, by the name its managers gave it (#120), and
 * who they play with and against. In the river only round 1 is drawn, so it says how the rest go.
 */
function PlayerRounds({ name, rounds, river }: { name: string; rounds: PlayerRound[]; river: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-sm font-semibold">Your rounds</h4>
      <ol aria-label={`${name}'s rounds`} className="flex flex-col divide-y divide-border text-sm">
        {rounds.map((round) => (
          <li key={Number(round.round)} className="py-1.5">
            <p className="font-medium break-words">
              Round {Number(round.round)} · {hhmm(round.startTime)} · {courtLabel(round)}
              {round.singles && " · singles"}
            </p>
            <p className="break-words text-fg-muted">{describeGame(round)}</p>
          </li>
        ))}
      </ol>
      {river && <p className="text-sm text-fg-muted">{SOCIAL_FORMATS.find((format) => format.value === "UpAndDownTheRiver")?.rule}</p>}
    </div>
  );
}

/**
 * One of the member's Players on a week (#15): where they stand, their rounds once the draw's made (#16), and their
 * reply while the week is open. A Player a
 * limit keeps out sees who the Social is for, and can't say In or Maybe. One who has an answer already (a manager added
 * them) may send it again, with the singles tick, or drop out, and then only a manager can put them back (#330; #332
 * review).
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
  courts: number | string;
  list: Schemas["SocialSessionList"];
  draw: SocialDraw | null;
  limits: { minLevel: number | string | null; maxLevel: number | string | null; gender: SocialGender | null };
}) {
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
      {/* A week that's off has no games, though its draw is kept for its coming back. */}
      {draw && place.kind === "playing" && status !== "Cancelled" && (
        <PlayerRounds name={player.name} rounds={player.rounds} river={draw.format === "UpAndDownTheRiver"} />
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
                  Two left over get a singles court if two or more tick this. Everyone who ticked takes turns on it. It saves with your In
                  or Maybe.
                </span>
              </span>
            </label>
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

/**
 * The member's replies to a week (#15), one for each of their Players in the Club: In, Maybe or Out, the singles tick
 * where singles are allowed, and where each stands now ("You're playing", "Waiting: 3rd", "Maybe"), with their rounds
 * once the draw's made (#16). Replies are taken while the week is open, until it starts; otherwise it says why not, and
 * each Player's answer stays shown.
 */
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
  /** The Social has ended: nothing about its weeks changes. */
  ended: boolean;
  singles: SocialSingles;
  courts: number | string;
  list: Schemas["SocialSessionList"];
  /** The week's draw, once it's made (#16): it says who plays, and each Player's rounds. */
  draw: SocialDraw | null;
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
            draw={draw}
            limits={limits}
          />
        ))}
      </div>
    </Card>
  );
}
