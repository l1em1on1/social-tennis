import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";

/**
 * `played` and `retirement` are played results; `walkover` and `void` are a
 * Manager's resolutions of an unplayed Game; `withdrawn` waits for one;
 * `pending` means no Score yet.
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

/** Its Score first, as one from before someone left still counts. */
export function resultStatus(game: { score: { retired: boolean } | null; notPlayed: boolean; withdrawn: boolean }): ResultStatus {
  if (game.score) return game.score.retired ? "retirement" : "played";
  if (game.notPlayed) return "void";
  return game.withdrawn ? "withdrawn" : "pending";
}

export function ResultStatusBadge({ status }: { status: ResultStatus }): ReactNode {
  const { label, tone } = statuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}
