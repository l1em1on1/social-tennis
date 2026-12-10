import type { ScoreEntryMode } from "@/components/score-entry-form";
import type { components } from "@/lib/api/schema";

type Game = components["schemas"]["GetGameResponse"];
type Operations = components["schemas"]["GameOperations"];

/**
 * What may be done with a Game now by whoever is looking at it: the API's own answer to each write (#289), so a screen
 * doesn't work the rule out again. The API answers for any Player the User holds; a Player's writes are offered to the
 * Acting Player alone, and only if they play in it (#11: a sub does, whoever they play for doesn't).
 */
export function operationsFor(game: Pick<Game, "operations" | "yourPlayerIds">, actingPlayerId: string | undefined): Operations {
  const playing = actingPlayerId !== undefined && game.yourPlayerIds.includes(actingPlayerId);
  return playing ? game.operations : { ...game.operations, enterScore: null, correctScore: null, arrange: null };
}

/** The ways a Score goes in, a Player's before a manager's: a manager who plays in the Game is offered the Player's. */
const SCORE_ENTRIES = [
  ["enter", "enterScore"],
  ["correct", "correctScore"],
  ["record", "recordScore"],
  ["override", "overrideScore"],
] as const satisfies readonly (readonly [ScoreEntryMode, keyof Operations])[];

/** How the Game's Score goes in now, or is changed, by whom these answers are for. Null when it can't. */
export function scoreEntryMode(operations: Operations): ScoreEntryMode | null {
  return SCORE_ENTRIES.find(([, operation]) => operations[operation] === "permitted")?.[0] ?? null;
}
