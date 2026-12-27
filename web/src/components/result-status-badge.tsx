import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import type { ScoreTurn } from "@/lib/game";
import { gameStatusWords } from "@/words/game";

/**
 * `played` and `retirement` are played results; `walkover` and `void` are a
 * Manager's resolutions of an unplayed Game; `withdrawn` waits for one;
 * `pending` means no Score yet; `confirm` waits for the reader's word, and
 * `queried` for the two sides to agree.
 */
type ResultStatus = "played" | "retirement" | "walkover" | "void" | "withdrawn" | "pending" | "confirm" | "queried";

const tones: Record<ResultStatus, BadgeTone> = {
  played: "success",
  retirement: "accent",
  walkover: "info",
  void: "neutral",
  withdrawn: "neutral",
  pending: "warning",
  confirm: "warning",
  queried: "warning",
};

type Score = components["schemas"]["LadderGameScore"];

/** Its Score first, as one from before someone left still counts. Without a turn, nobody is asked to confirm. */
export function resultStatus(game: {
  score: Pick<Score, "retired" | "confirmation"> | null;
  notPlayed: boolean;
  withdrawn: boolean;
  turn?: ScoreTurn | null;
}): ResultStatus {
  if (game.score?.confirmation === "Queried") return "queried";
  if (game.turn === "Answer") return "confirm";
  if (game.score) return game.score.retired ? "retirement" : "played";
  if (game.notPlayed) return "void";
  return game.withdrawn ? "withdrawn" : "pending";
}

export function ResultStatusBadge({ status }: { status: ResultStatus }): ReactNode {
  return <Badge tone={tones[status]}>{gameStatusWords[status]}</Badge>;
}
