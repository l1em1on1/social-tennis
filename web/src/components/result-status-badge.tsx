import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import type { ScoreTurn } from "@/lib/game";

/**
 * `played` and `retirement` are played results; `walkover` and `void` are a
 * Manager's resolutions of an unplayed Game; `withdrawn` waits for one;
 * `pending` means no Score yet; `confirm` waits for the reader's word, and
 * `queried` for the two sides to agree.
 */
type ResultStatus = "played" | "retirement" | "walkover" | "void" | "withdrawn" | "pending" | "confirm" | "queried";

const statuses: Record<ResultStatus, { label: string; tone: BadgeTone }> = {
  played: { label: "Played", tone: "success" },
  retirement: { label: "Retirement", tone: "accent" },
  walkover: { label: "Walkover", tone: "info" },
  void: { label: "Void", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  pending: { label: "Score needed", tone: "warning" },
  confirm: { label: "Confirm score", tone: "warning" },
  queried: { label: "Score queried", tone: "warning" },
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
  const { label, tone } = statuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}
