import type { components } from "@/lib/api/schema";

export type Ladder = components["schemas"]["GetLeagueLadderResponse"];
export type Division = Ladder["divisions"][number];
type Competitor = components["schemas"]["LadderCompetitor"];

export const names = (competitor: Competitor): string => competitor.players.map((player) => player.name).join(" & ");

export function teamName(competitors: Competitor[], teamId: string): string {
  const team = competitors.find((competitor) => competitor.teamId === teamId);
  return team ? names(team) : "";
}

export const teamsOf = (competitors: Competitor[], playerId: string | undefined): string[] =>
  competitors.filter((competitor) => competitor.players.some((player) => player.playerId === playerId)).map(({ teamId }) => teamId);
