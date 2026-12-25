import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";

/**
 * Where a Game's result stands (CONTEXT: Game, Score, Retirement, Walkover).
 * `played` and `retirement` are played results; `walkover` and `void` are
 * Manager resolutions of an unplayed Game; `withdrawn` waits for one, as
 * someone in it has left the League; `pending` means no Score yet.
 */
type ResultStatus = "played" | "retirement" | "walkover" | "void" | "withdrawn" | "pending";

const statuses: Record<ResultStatus, { label: string; tone: BadgeTone }> = {
  played: { label: "Played", tone: "success" },
  retirement: { label: "Retirement", tone: "accent" },
  walkover: { label: "Walkover", tone: "info" },
  void: { label: "Void", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  pending: { label: "Score needed", tone: "warning" },
};

/** Where a Game stands: its Score first, as one from before someone left still counts, then what stops it. */
export function resultStatus(game: { score: { retired: boolean } | null; notPlayed: boolean; withdrawn: boolean }): ResultStatus {
  if (game.score) return game.score.retired ? "retirement" : "played";
  if (game.notPlayed) return "void";
  return game.withdrawn ? "withdrawn" : "pending";
}

/** How a Game stands, in a word or two. */
export function ResultStatusBadge({ status }: { status: ResultStatus }): ReactNode {
  const { label, tone } = statuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}
