import type { ScoreEntryMode } from "@/components/score-entry-form";
import type { components } from "@/lib/api/schema";

type Game = components["schemas"]["GetGameResponse"];
type Operations = components["schemas"]["GameOperations"];

/**
 * The API's own answer to each write, so a screen doesn't work the rule out
 * again. It answers for any Player the User holds; a Player's writes are
 * offered to the Acting Player alone, and only if they play in it (a sub does,
 * whoever they play for doesn't).
 */
export function operationsFor(game: Pick<Game, "operations" | "yourPlayerIds">, actingPlayerId: string | undefined): Operations {
  const playing = actingPlayerId !== undefined && game.yourPlayerIds.includes(actingPlayerId);
  return playing ? game.operations : { ...game.operations, enterScore: null, correctScore: null, arrange: null };
}

/**
 * A Player's before a manager's: a manager who plays in the Game is offered the
 * Player's.
 */
const SCORE_ENTRIES = [
  ["enter", "enterScore"],
  ["correct", "correctScore"],
  ["record", "recordScore"],
  ["override", "overrideScore"],
] as const satisfies readonly (readonly [ScoreEntryMode, keyof Operations])[];

export type ScoreTurn = components["schemas"]["ScoreTurn"];

export const turnOf = (game: Game, actingPlayerId: string | undefined): ScoreTurn | null =>
  game.score?.confirmation?.turns.find(({ playerId }) => playerId === actingPlayerId)?.turn ?? null;

export function scoreEntryMode(operations: Operations, turn: ScoreTurn | null = null): ScoreEntryMode | null {
  if (turn === "Answer" || turn === "Reconsider") return "query";
  return SCORE_ENTRIES.find(([, operation]) => operations[operation] === "permitted")?.[0] ?? null;
}
