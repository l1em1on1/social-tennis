import type { ReactNode } from "react";
import { Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { scoreSocialGame } from "@/lib/actions/socials";
import type { DrawPlace, GameScore } from "@/lib/social";

/**
 * A partner to a line (a name broken across two lines reads as unfinished),
 * heard as one: "Alex Morgan and Sam Morgan".
 */
function SideNames({ side }: { side: readonly DrawPlace[] }): ReactNode {
  return side.map((place, index) => (
    // A name that wraps hangs its later lines, so where one partner ends and the next begins still shows.
    <span key={index} className="block pl-3 -indent-3">
      {/* Spaced both sides, so its text reads as heard too: "Alex Morgan and Sam Morgan". */}
      {index > 0 && <span className="sr-only">{" and "}</span>}
      {place.empty || !place.name ? "Empty place" : place.name}
    </span>
  ));
}

type Scored = { id: string; side1: readonly DrawPlace[]; side2: readonly DrawPlace[]; score: GameScore | null };

/**
 * A change sends the version it was read with, so two at once can't overwrite
 * each other unseen (ADR-0018). The button's name says which game, for a screen
 * reader among many.
 */
export function SocialScoreSheet({
  socialId,
  date,
  manage,
  round,
  court,
  game,
  river,
  short = false,
  triggerClassName,
  whose,
}: {
  socialId: string;
  date: string;
  /** From its managers' page, where the sheet sends them back. */
  manage: boolean;
  round: number;
  /** Its name, or "Court 2". */
  court: string;
  game: Scored;
  /** Where a game can't end level. */
  river: boolean;
  /** A word on the button, for a court's narrow card: "Score", "Change". */
  short?: boolean;
  triggerClassName?: string;
  /**
   * Two Players on one login in one game each have a night, so each sheet's
   * boxes need ids of their own.
   */
  whose?: string;
}): ReactNode {
  const label = game.score ? (short ? "Change" : "Change the score") : short ? "Score" : "Put the score in";
  const box = (side: 1 | 2): string => `score-${whose ? `${whose}-` : ""}${game.id}-${side}`;
  return (
    <Sheet
      title={`Round ${round} · ${court}`}
      trigger={label}
      triggerLabel={`${label}, round ${round}, ${court}`}
      triggerVariant="secondary"
      triggerClassName={triggerClassName}
    >
      <form action={scoreSocialGame} className="flex flex-col gap-4">
        <input type="hidden" name="socialId" value={socialId} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="gameId" value={game.id} />
        <input type="hidden" name="from" value={manage ? "manage" : "member"} />
        {game.score && <input type="hidden" name="version" value={String(game.score.version)} />}
        <p className="text-fg-muted">
          {river
            ? "How many games did each side win? A river game can't end level: settle it on court first."
            : "How many games did each side win?"}
        </p>
        {/* Each side's label above its box, a partner to a line, and the boxes on one line however many lines the
            labels take: the labels share the first row, at its foot, the boxes the second. */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {([1, 2] as const).map((side) => (
            <label key={side} htmlFor={box(side)} className="self-end text-sm font-medium wrap-anywhere">
              <SideNames side={side === 1 ? game.side1 : game.side2} />
            </label>
          ))}
          {([1, 2] as const).map((side) => (
            <Input
              key={side}
              id={box(side)}
              name={`side${side}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={99}
              required
              defaultValue={game.score ? (side === 1 ? game.score.side1 : game.score.side2) : undefined}
            />
          ))}
        </div>
        <SubmitButton fullWidth pendingLabel="Saving the score…">
          Save the score
        </SubmitButton>
      </form>
    </Sheet>
  );
}
