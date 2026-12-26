import type { ScoreEntryMode } from "@/components/score-entry-form";
import type { components } from "@/lib/api/schema";

type Game = components["schemas"]["GetGameResponse"];
type Confirmation = components["schemas"]["GameScoreConfirmation"];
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

/** Whose move a Score that isn't settled is: the side asked answers it, the side that entered it decides on a query. */
export type ScoreTurn = "answer" | "decide";

export function scoreTurn(confirmation: Pick<Confirmation, "status" | "askedSide">, side: number): ScoreTurn | null {
  if (confirmation.status === "Confirmed") return null;
  if (confirmation.askedSide === side) return "answer";
  return confirmation.status === "Queried" ? "decide" : null;
}

/** None for a Player who doesn't play in it, or once its Score can't be changed. */
export function turnOf(game: Game, may: Operations, actingPlayerId: string | undefined): ScoreTurn | null {
  const side = game.sides.find(({ players }) => players.some(({ playerId }) => playerId === actingPlayerId))?.side;
  const confirmation = game.score?.confirmation;
  return confirmation && side !== undefined && may.correctScore === "permitted" ? scoreTurn(confirmation, side) : null;
}

export function scoreEntryMode(operations: Operations, turn: ScoreTurn | null = null): ScoreEntryMode | null {
  if (turn === "answer") return "query";
  return SCORE_ENTRIES.find(([, operation]) => operations[operation] === "permitted")?.[0] ?? null;
}
