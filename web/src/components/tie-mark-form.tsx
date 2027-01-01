import { tieWords as words } from "@/words/tie-mark";
import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import type { components } from "@/lib/api/schema";
import { markTie } from "@/lib/actions/league-stages";
import { andList } from "@/lib/list";

type PlayersTie = components["schemas"]["LadderPlayersTie"];

/**
 * In a middle Division where all four are level, one group decides both who
 * goes up and who goes down: the Player marked for one can't be marked for the
 * other.
 */
export function markedOtherWay(tie: PlayersTie, ties: PlayersTie[]): string | undefined {
  const same = (a: string[], b: string[]): boolean => [...a].sort().join() === [...b].sort().join();
  return ties.find((other) => other.place !== tie.place && same(other.teamIds, tie.teamIds))?.mark?.teamId;
}

/**
 * However they decided it, the last answer stands, and the Manager can still
 * change it at the close.
 */
export function TieMarkForm({
  leagueId,
  playerId,
  division,
  tie,
  names,
  gameId,
  otherWay,
}: {
  leagueId: string;
  playerId: string;
  division: number;
  tie: PlayersTie;
  /** By their Team of one. */
  names: Record<string, string>;
  /** The Game it's said from, to come back to; the ladder otherwise. */
  gameId?: string;
  /**
   * Already marked to go the other way from the same group (`markedOtherWay`):
   * not offered.
   */
  otherWay?: string;
}): ReactNode {
  const direction = tie.place === "Up" ? words.up : words.down;
  const legend = words.legend({ direction, division });
  return (
    <form action={markTie} className="flex flex-col gap-3 rounded-md border border-accent bg-accent-muted p-3 text-sm">
      <input type="hidden" name="leagueId" value={leagueId} />
      <input type="hidden" name="playerId" value={playerId} />
      <input type="hidden" name="division" value={division} />
      <input type="hidden" name="place" value={tie.place} />
      {gameId && <input type="hidden" name="gameId" value={gameId} />}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">{legend}</legend>
        <p className="text-fg-muted">{words.choose({ names: andList(tie.teamIds.map((teamId) => names[teamId] ?? "")), direction })}</p>
        {tie.teamIds
          .filter((teamId) => teamId !== otherWay)
          .map((teamId) => (
            <label key={teamId} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="teamId"
                value={teamId}
                defaultChecked={tie.mark?.teamId === teamId}
                required
                className="size-5 accent-[var(--color-accent)]"
              />
              <span className="font-medium">{names[teamId] ?? ""}</span>
            </label>
          ))}
      </fieldset>
      {tie.mark && <p>{words.marked({ markedBy: tie.mark.markedBy, name: names[tie.mark.teamId] ?? "", direction })}</p>}
      <div>
        <SubmitButton pendingLabel={words.saving}>{tie.mark ? words.change : words.save}</SubmitButton>
      </div>
    </form>
  );
}

/** For anyone not in that Division. */
export function describePlayersTie(tie: PlayersTie, names: Record<string, string>): string {
  const direction = tie.place === "Up" ? words.up : words.down;
  return tie.mark
    ? words.decided({ name: names[tie.mark.teamId] ?? "", direction, markedBy: tie.mark.markedBy })
    : words.waiting({ names: andList(tie.teamIds.map((teamId) => names[teamId] ?? "")), direction });
}
