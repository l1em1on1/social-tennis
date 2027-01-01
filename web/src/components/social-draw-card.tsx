import { socialDrawWords as words, emptyPlaces } from "@/words/social-draw";
import { describeCourtsFilled } from "@/words/social-courts";
import { socialScoreWords } from "@/words/social-scores";
import type { ReactNode } from "react";
import { SocialAddGame } from "@/components/social-add-game";
import { SocialBoard } from "@/components/social-board";
import { SocialDraw } from "@/components/social-draw";
import { SocialNight } from "@/components/social-night";
import { SocialScores } from "@/components/social-scores";
import { SocialWeekStats } from "@/components/social-week-stats";
import { Badge } from "@/components/ui/badge";
import { ButtonStack } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Note } from "@/components/ui/note";
import { makeSocialDraw, removeSocialDraw } from "@/lib/actions/social-draw";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { socialWeekStats } from "@/lib/social-week-stats";
import { SOCIAL_FORMATS, describeFormat, drawPlaces, waitingForDraw, whoMovesIfRedrawn, whyOutOfDate } from "@/lib/social";

type Week = Pick<
  components["schemas"]["GetSocialSessionResponse"],
  | "date"
  | "status"
  | "format"
  | "riverStart"
  | "startTime"
  | "endTime"
  | "roundMinutes"
  | "keepScores"
  | "courts"
  | "list"
  | "draw"
  | "yourPlayers"
>;

/**
 * Its managers make it again or take it away until the week starts, and swap
 * names in it until it ends. A week that's off shows members no draw, though
 * it's kept for its coming back.
 */
export function SocialDrawCard({
  socialId,
  week,
  manage,
  ended,
}: {
  socialId: string;
  week: Week;
  manage: boolean;
  ended: boolean;
}): ReactNode {
  const { draw, list, status, date } = week;
  const open = status === "Open" && !ended;
  const fields = (
    <>
      <input type="hidden" name="socialId" value={socialId} />
      <input type="hidden" name="date" value={date} />
    </>
  );

  if (!draw) {
    if (!manage || !open) return null;
    const tooFew = list.playing.length === 0;
    return (
      <Card title={words.title}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fg-muted">{tooFew ? words.tooFew : words.ready}</p>
          <form action={makeSocialDraw}>
            {fields}
            <SubmitButton fullWidth disabled={tooFew} pendingLabel={words.making}>
              {words.make}
            </SubmitButton>
          </form>
        </div>
      </Card>
    );
  }
  if (!manage && status === "Cancelled") return null;

  const river = draw.format === "UpAndDownTheRiver";
  const rounds = draw.roundCount;
  // The river's rounds come one at a time, from the scores: the latest so far.
  const latest = draw.rounds.at(-1)?.round ?? 1;
  const { empty } = drawPlaces(draw);
  const scoring = { socialId, date, draw };
  const yours = new Set(week.yourPlayers.map((player) => player.playerId));
  // Its managers swap names until the week ends, on the night too; they make it again, or take it away, until it starts.
  const changing = !ended && (status === "Open" || status === "Started");
  const swappable = manage && changing;
  const waiting = waitingForDraw(list, draw);
  const outOfDate = manage && draw.outOfDate && swappable;
  const moves = whoMovesIfRedrawn(draw);
  const hasStats = socialWeekStats(draw).length > 0;

  return (
    <Card title={words.title} aside={outOfDate ? <Badge tone="warning">{words.stale}</Badge> : undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-fg-muted">
            {describeFormat(draw.format, draw.riverStart)} · {river ? words.progress({ latest, total: rounds }) : words.rounds(rounds)} ·{" "}
            {describeCourtsFilled({ doublesCourts: draw.doublesCourts, singlesCourts: draw.singlesCourts })}
          </p>
          {river && <p>{SOCIAL_FORMATS.find((format) => format.value === "UpAndDownTheRiver")?.rule}</p>}
          {river && week.keepScores && status !== "Cancelled" && <p>{socialScoreWords.river}</p>}
          {manage && status === "Cancelled" && <p>{words.off}</p>}
        </div>

        {empty > 0 && status !== "Cancelled" && (
          <Note tone="warning" compact>
            <p>{emptyPlaces({ empty, reader: !changing ? "over" : manage ? "manager" : "member", someoneWaiting: waiting.length > 0 })}</p>
          </Note>
        )}

        {outOfDate && (
          <Note tone="warning" compact>
            <p className="font-semibold">{words.staleTitle}</p>
            {whyOutOfDate(week, list, draw).map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
            {moves && <p>{moves}</p>}
            <p>{open ? words.refresh : words.underway}</p>
          </Note>
        )}

        {swappable && <p className="text-sm">{words.swap(draw.rounds.some((round) => round.scored))}</p>}

        {manage ? (
          <SocialDraw socialId={socialId} date={date} draw={draw} waiting={swappable ? waiting : []} swappable={swappable} />
        ) : (
          // Members: their own night first, then everyone's court each round, then the pairings or scores.
          <>
            <SocialNight players={week.yourPlayers} scoring={scoring} />
            {/* This week's stats, once there's a complete result to count, come last on a phone, and beside the board
                from md. */}
            <div className={cx("flex flex-col gap-4", hasStats && "md:grid md:grid-cols-2 md:items-start")}>
              <SocialBoard date={date} draw={draw} yours={yours} />
              <div className="md:col-span-2 md:row-start-2">
                <SocialScores date={date} draw={draw} />
              </div>
              {hasStats && <SocialWeekStats draw={draw} yours={yours} />}
            </div>
          </>
        )}

        {draw.canAddGames && (
          <SocialAddGame socialId={socialId} date={date} manage={manage} draw={draw} courts={week.courts} yours={yours} />
        )}

        {manage && open && (
          <ButtonStack>
            <Sheet
              title={words.remakeTitle}
              trigger={words.remake}
              triggerVariant={draw.outOfDate ? "primary" : "secondary"}
              triggerClassName="w-full"
            >
              <p className="text-fg-muted">{words.restart}</p>
              <form action={makeSocialDraw}>
                {fields}
                <input type="hidden" name="again" value="1" />
                <SubmitButton fullWidth pendingLabel={words.making}>
                  {words.confirmRemake}
                </SubmitButton>
              </form>
            </Sheet>
            <Sheet title={words.removeTitle} trigger={words.remove} triggerVariant="ghost" triggerClassName="w-full">
              <p className="text-fg-muted">{words.removed}</p>
              <form action={removeSocialDraw}>
                {fields}
                <SubmitButton variant="danger" fullWidth pendingLabel={words.removing}>
                  {words.confirmRemove}
                </SubmitButton>
              </form>
            </Sheet>
          </ButtonStack>
        )}
      </div>
    </Card>
  );
}
