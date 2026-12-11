import { DivisionMark } from "@/components/division-mark";
import type { partnerSwapData } from "@/components/partner-messages";
import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";

export type League = components["schemas"]["GetLeagueResponse"];
export type Ladder = components["schemas"]["GetLeagueLadderResponse"];
export type Roster = ReturnType<typeof rosterOf>;
export type PartnerSwap = ReturnType<typeof partnerSwapData>;

/** Only these Types have Teams to pair: a Foursomes Player changes partner every Game. */
export const isDoubles = (league: League) => ["DoublesMen", "DoublesWomen", "DoublesMix"].includes(league.type);

/** The League's Teams by name, and what its manager can do with each now. `ladder` is the open Stage's, once it has started. */
export function rosterOf(league: League, ladder: Ladder | undefined) {
  const teamOf = (teamId: string | null) => league.teams.find((team) => team.id === teamId);
  const playerName = (playerId: string) => league.participants.find((participant) => participant.playerId === playerId)?.name ?? "";
  const onLadder = (teamId: string | null) => teamOf(teamId)?.position != null;
  const withdrawn = (teamId: string | null) => Boolean(teamOf(teamId)?.withdrawn);
  return {
    teamName: (teamId: string | null) => teamOf(teamId)?.playerIds.map(playerName).join(" & ") ?? "",
    /** Its Players can be removed, or unpaired. Not on the ladder, nor taken off it by a close: its results keep it. */
    canLeave: (teamId: string | null) => !onLadder(teamId) && !withdrawn(teamId),
    canWithdraw: (teamId: string | null) => Boolean(league.stage && !ladder?.ended && onLadder(teamId) && !withdrawn(teamId)),
  };
}

/** A Team's Division, once the League has started. A withdrawn one keeps its place until the close. */
export function PlaceBadge({ league, teamId }: { league: League; teamId: string | null }) {
  if (!league.stage) return null;
  const team = league.teams.find((candidate) => candidate.id === teamId);
  const withdrawn = team?.withdrawn && <Badge>Withdrawn</Badge>;
  if (team?.position == null) return withdrawn || <Badge>Not on the ladder</Badge>;
  return (
    <>
      <DivisionMark division={Number(team.division)} /> {withdrawn}
    </>
  );
}
