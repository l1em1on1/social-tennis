import { partnerWords, partnerNotices } from "@/words/league-partners";
import type { ReactNode } from "react";
import type { AtClose, SwapCandidate } from "@/components/partner-swap-form";
import type { PartnerTeam } from "@/components/partner-sheet";
import { Badge } from "@/components/ui/badge";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { type Query } from "@/lib/writes/core";

type League = components["schemas"]["GetLeagueResponse"];
type Addable = components["schemas"]["AddablePlayer"];

export function PartnerMessages({ query }: { query: Query }): ReactNode {
  const notice = partnerNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  return <DoneState tone="success">{notice.words}</DoneState>;
}

export interface PartnerSwap {
  team: (teamId: string) => PartnerTeam;
  sheet: { candidates: SwapCandidate[]; mixed: boolean; atClose: Exclude<AtClose, null> };
  /** "Bob leaves at the close", beside the Team. */
  leavingBadge: (teamId: string) => ReactNode;
  /** "Bob leaves Ann & Bob", in what waits on the close. */
  leavingLine: (teamId: string) => string;
}

/**
 * The new partner is an unpaired Player in the League, or a member of the Club
 * not in it, as the API allows. Not anyone in a request to join it still
 * waiting: the API refuses them (`in-a-request`).
 */
export function partnerSwapData(league: League, addable: Addable[]): PartnerSwap {
  const asking = new Set(
    league.joinRequests
      .filter((request) => request.status === "Pending")
      .flatMap((request) => [request.playerId, request.partner?.playerId ?? ""]),
  );
  const candidates: SwapCandidate[] = [
    ...league.participants
      .filter((participant) => participant.teamId === null && !asking.has(participant.playerId))
      .map((participant) => ({
        playerId: participant.playerId,
        name: participant.name,
        gender: participant.gender ?? null,
        inLeague: true,
      })),
    ...addable
      .filter((member) => !asking.has(member.playerId))
      .map((member) => ({
        playerId: member.playerId,
        name: member.name,
        gender: member.gender ?? null,
        inLeague: false,
        email: member.email,
      })),
  ];
  // As the API's StageDates.Next: no Stage after one ending on or after the League's end.
  const atClose: Exclude<AtClose, null> = !league.substitutesAllowed
    ? "subs-off"
    : league.stage && league.stage.endDate >= league.endDate
      ? "last-stage"
      : "allowed";
  const participant = (playerId: string): League["participants"][number] | undefined =>
    league.participants.find((candidate) => candidate.playerId === playerId);
  const team = (teamId: string): PartnerTeam => {
    const found = league.teams.find((candidate) => candidate.id === teamId);
    return {
      teamId,
      players: (found?.playerIds ?? []).map((playerId) => ({
        playerId,
        name: participant(playerId)?.name ?? "",
        gender: participant(playerId)?.gender ?? null,
      })),
      leavingPlayerId: found?.leavingPlayerId ?? null,
    };
  };
  const leaverName = (teamId: string): string | null => {
    const leaving = team(teamId).leavingPlayerId;
    return leaving ? (participant(leaving)?.name ?? "") : null;
  };
  return {
    team,
    sheet: { candidates, mixed: league.type === "DoublesMix", atClose },
    leavingBadge: (teamId: string): ReactNode => {
      const name = leaverName(teamId);
      return name !== null && <Badge tone="warning">{partnerWords.leaving(name)}</Badge>;
    },
    leavingLine: (teamId: string) => {
      const players = team(teamId).players;
      const name = leaverName(teamId);
      const teamName = players.map((player) => player.name).join(" & ");
      return name ? partnerWords.leaves({ name, teamName }) : teamName;
    },
  };
}
