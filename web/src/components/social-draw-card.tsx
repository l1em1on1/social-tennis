import type { ReactNode } from "react";
import { SocialAddGame } from "@/components/social-add-game";
import { SocialBoard } from "@/components/social-board";
import { SocialDraw } from "@/components/social-draw";
import { SocialNight } from "@/components/social-night";
import { SocialScores } from "@/components/social-scores";
import { Badge } from "@/components/ui/badge";
import { ButtonStack } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Note } from "@/components/ui/note";
import { makeSocialDraw, removeSocialDraw } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import {
  RIVER_SCORES,
  SOCIAL_FORMATS,
  describeCourtsFilled,
  describeFormat,
  drawPlaces,
  waitingForDraw,
  whoMovesIfRedrawn,
  whyOutOfDate,
} from "@/lib/social";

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
 * What an empty place says above the draw: "A place is empty in every round.", and while the week can still change, who
 * fills it. A manager does, by hand: nobody waiting takes one by themselves.
 */
function emptyPlaces(empty: number, reader: "member" | "manager" | "over", someoneWaiting: boolean): string {
  const which = `${empty === 1 ? "A place is" : `${empty} places are`} empty in every round`;
  const it = empty === 1 ? "it" : "them";
  if (reader === "over") return `${which}.`;
  if (reader === "member") return `${which}. Whoever runs this social fills ${it}.`;
  return someoneWaiting
    ? `${which}. To fill ${empty === 1 ? "it, tap it" : "one, tap it"}, then someone not in the draw.`
    : `${which}: nobody's waiting to take ${it}. Once someone's in, you can give ${empty === 1 ? "it to them" : "them one"}.`;
}

/**
 * A week's draw on its page: who plays with and against whom in each round. Its managers make it from the top of the
 * list while the week is open, make it again or take it away until it starts, and swap names in it until it ends, on
 * each round's courts (`SocialDraw`); those buttons sit beside it. When the week has changed under it, it says why,
 * who a draw made again would bring in or leave waiting, and offers to make it again. Members see it from the time
 * it's made: their own Players' rounds as cards (`SocialNight`), then the board of everyone's court each round
 * (`SocialBoard`). A week that's off shows them none, though it's kept for its coming back.
 *
 * Where the week keeps scores, each game takes its score once the week has started: on its court's card for its
 * managers, on a member's own cards, with every game's score under the board (`SocialScores`). In the river the
 * rounds after the first come from the scores, and a game can be added by picking its players (`SocialAddGame`).
 */
export function SocialDrawCard({
  socialId,
  week,
  manage,
  ended,
}: {
  socialId: string;
  week: Week;
  /** Its managers' page: they make and change it. */
  manage: boolean;
  /** The Social has ended: nothing about its weeks changes. */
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
      <Card title="The draw">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fg-muted">
            {tooFew
              ? "There aren't enough in for a court yet, so there's nothing to draw."
              : "Make it when the list's ready: it draws who's playing, from the top. You can make it again until the week starts."}
          </p>
          <form action={makeSocialDraw}>
            {fields}
            <SubmitButton fullWidth disabled={tooFew} pendingLabel="Making the draw…">
              Make the draw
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

  return (
    <Card title="The draw" aside={outOfDate ? <Badge tone="warning">Out of date</Badge> : undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-fg-muted">
            {describeFormat(draw.format, draw.riverStart)} ·{" "}
            {river ? `round ${latest} of ${rounds}` : `${rounds} ${rounds === 1 ? "round" : "rounds"}`} ·{" "}
            {describeCourtsFilled({ doublesCourts: draw.doublesCourts, singlesCourts: draw.singlesCourts })}
          </p>
          {river && <p>{SOCIAL_FORMATS.find((format) => format.value === "UpAndDownTheRiver")?.rule}</p>}
          {river && week.keepScores && status !== "Cancelled" && <p>{RIVER_SCORES}</p>}
          {manage && status === "Cancelled" && <p>It&apos;s off, so its draw stays as it is, and comes back with the week.</p>}
        </div>

        {empty > 0 && status !== "Cancelled" && (
          <Note tone="warning" compact>
            <p>{emptyPlaces(empty, !changing ? "over" : manage ? "manager" : "member", waiting.length > 0)}</p>
          </Note>
        )}

        {outOfDate && (
          <Note tone="warning" compact>
            <p className="font-semibold">The draw&apos;s out of date</p>
            {whyOutOfDate(week, list, draw).map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
            {moves && <p>{moves}</p>}
            <p>{open ? "Make it again to bring it up to date." : "It's under way, so it stays as it is: swap names to change it."}</p>
          </Note>
        )}

        {swappable && (
          <p className="text-sm">
            Tap two names in a round to swap them, for that round only. Tap a name and someone not in the draw to give them that place, in
            every round{draw.rounds.some((round) => round.scored) ? " without a score" : ""}.
          </p>
        )}

        {manage ? (
          <SocialDraw socialId={socialId} date={date} draw={draw} waiting={swappable ? waiting : []} swappable={swappable} />
        ) : (
          // Members: their own night first, then everyone's court each round, then every game's score.
          <>
            <SocialNight players={week.yourPlayers} scoring={scoring} />
            <SocialBoard date={date} draw={draw} yours={yours} />
            <SocialScores date={date} draw={draw} />
          </>
        )}

        {draw.canAddGames && (
          <SocialAddGame socialId={socialId} date={date} manage={manage} draw={draw} courts={week.courts} yours={yours} />
        )}

        {manage && open && (
          <ButtonStack>
            <Sheet
              title="Make the draw again?"
              trigger="Make the draw again"
              triggerVariant={draw.outOfDate ? "primary" : "secondary"}
              triggerClassName="w-full"
            >
              <p className="text-fg-muted">
                It starts over from the list as it is now, in its order. Any names you swapped in the draw go back.
              </p>
              <form action={makeSocialDraw}>
                {fields}
                <input type="hidden" name="again" value="1" />
                <SubmitButton fullWidth pendingLabel="Making the draw…">
                  Make it again
                </SubmitButton>
              </form>
            </Sheet>
            <Sheet title="Take the draw away?" trigger="Take the draw away" triggerVariant="ghost" triggerClassName="w-full">
              <p className="text-fg-muted">
                Its rounds go, and everyone&apos;s places in them. The list stays as it is, and you can make the draw again until the week
                starts.
              </p>
              <form action={removeSocialDraw}>
                {fields}
                <SubmitButton variant="danger" fullWidth pendingLabel="Taking it away…">
                  Take it away
                </SubmitButton>
              </form>
            </Sheet>
          </ButtonStack>
        )}
      </div>
    </Card>
  );
}
