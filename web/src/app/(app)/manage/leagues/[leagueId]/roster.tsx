import type { ReactNode } from "react";
import { DivisionMark } from "@/components/division-mark";
import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";

export type League = components["schemas"]["GetLeagueResponse"];
export type Ladder = components["schemas"]["GetLeagueLadderResponse"];

/** A League's Teams, as its Manager page asks about them. */
export interface Roster {
  /** "Ann Lee & Bob Ray". */
  teamName: (teamId: string | null) => string;
  /** Its Players can be removed, or unpaired. Not on the ladder, nor taken off it by a close: its results keep it. */
  canLeave: (teamId: string | null) => boolean;
  canWithdraw: (teamId: string | null) => boolean;
}

/** The League's Teams by name, and what its manager can do with each now. `ladder` is the open Stage's, once it has started. */
export function rosterOf(league: League, ladder: Ladder | undefined): Roster {
  /** The Team with this id; none for a Player not paired yet. */
  const teamOf = (teamId: string | null): League["teams"][number] | undefined => league.teams.find((team) => team.id === teamId);
  /** A participant's name by their Player id; empty for one no longer in the League. */
  const playerName = (playerId: string): string => league.participants.find((participant) => participant.playerId === playerId)?.name ?? "";
  /** Whether the Team has a place on the ladder of the League's latest Stage, which still counts once the League has ended. */
  const onLadder = (teamId: string | null): boolean => teamOf(teamId)?.position != null;
  /** Whether the Team has withdrawn; no for a Player not paired yet. */
  const withdrawn = (teamId: string | null): boolean => Boolean(teamOf(teamId)?.withdrawn);
  return {
    teamName: (teamId: string | null) => teamOf(teamId)?.playerIds.map(playerName).join(" & ") ?? "",
    canLeave: (teamId: string | null) => !onLadder(teamId) && !withdrawn(teamId),
    canWithdraw: (teamId: string | null) => Boolean(league.stage && !ladder?.ended && onLadder(teamId) && !withdrawn(teamId)),
  };
}

/** A Team's Division, before its names, once the League has started: a space for one off the ladder, so names line up. */
export function PlaceMark({ league, teamId }: { league: League; teamId: string | null }): ReactNode {
  if (!league.stage) return null;
  const division = league.teams.find((team) => team.id === teamId)?.division;
  return division == null ? <span className="w-7 shrink-0" /> : <DivisionMark division={division} />;
}

/** After a Team's names, once the League has started: it has withdrawn, or isn't on the ladder. */
export function PlaceBadge({ league, teamId }: { league: League; teamId: string | null }): ReactNode {
  if (!league.stage) return null;
  const team = league.teams.find((candidate) => candidate.id === teamId);
  if (team?.withdrawn) return <Badge>Withdrawn</Badge>;
  // A Team on the ladder has its place's Division; one off it has neither (GetLeague).
  return team?.division == null ? <Badge>Not on the ladder</Badge> : null;
}
