import type { ReactNode } from "react";
import type { AtClose, SwapCandidate } from "@/components/partner-swap-form";
import type { PartnerTeam } from "@/components/partner-sheet";
import { Badge } from "@/components/ui/badge";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { didntSave, notices, type Query } from "@/lib/writes/core";

type League = components["schemas"]["GetLeagueResponse"];
type Addable = components["schemas"]["AddablePlayer"];

/**
 * What a partner change said, back on the page it came from: the League's Manager page, or its close screen
 * (ADR-0042). Why it didn't, by the API's type or the form's own, or what it did. `changePartner` and
 * `takeBackPartnerLeaving` land here, and `PartnerMessages` reads it on both pages.
 */
export const partnerNotices = notices("partner", {
  refused: {
    "not-doubles": didntSave("Only a doubles team changes partner."),
    "already-withdrawn": didntSave("That team has withdrawn already."),
    "not-on-the-ladder": didntSave(
      "That team isn't on the ladder of an open Stage any more: the Stage has closed, or the league has ended.",
    ),
    "not-a-club-member": didntSave("The new partner isn't a member of the club any more. Pick someone else."),
    "in-a-team": didntSave("The new partner has a partner in this league already. Pick someone else, or unpair them first."),
    "in-a-request": didntSave("The new partner is in a request to join this league. Decide that request first, or pick someone else."),
    "already-in-game": didntSave(
      "The new partner is down as a sub in one of the team's games still to play. Take them out of it first, or pick someone else.",
    ),
    "not-the-asker": didntSave("The other player asked to leave. Pick them as the one leaving instead, or decide their request first."),
    "already-decided": {
      title: "They've left already",
      description: "Someone settled it while you were looking: the team withdrew, or the new partner's in.",
    },
    "already-leaving": didntSave("The other player leaves at the close already. Change them instead, or take that back first."),
    "substitutes-off": didntSave("Subs are off in this league, so the team can't play on until the close. Swap now, or withdraw the team."),
    "last-stage": didntSave("This is the league's last Stage, so nobody would play after the close. Swap now, or withdraw the team."),
    pick: didntSave("Pick the new partner, then save again."),
    invalid: didntSave("Some of the choices weren't ones this form offers. Reload and try again."),
    // A refusal with no words of its own.
    changed: didntSave("Things moved while you were picking. Have a look and try again."),
  },
  done: {
    swapped: "Done! The new partner's in, and plays the team's games still to play. The player who left has left the league.",
    leaving: "Got it! They play on, with subs when they need them. Name the new partner before you close the Stage.",
    stays: "Done! They stay, and nothing waits on the close for them.",
  },
});

/** What the last change of partners came to: done, or why not. */
export function PartnerMessages({ query }: { query: Query }): ReactNode {
  const notice = partnerNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  return <DoneState tone="success">{notice.words}</DoneState>;
}

/** What the partner sheets need from a League, and what waits on its close. */
export interface PartnerSwap {
  team: (teamId: string) => PartnerTeam;
  sheet: { candidates: SwapCandidate[]; mixed: boolean; atClose: Exclude<AtClose, null> };
  /** "Bob leaves at the close", beside the Team. */
  leavingBadge: (teamId: string) => ReactNode;
  /** "Bob leaves Ann & Bob", in what waits on the close. */
  leavingLine: (teamId: string) => string;
}

/**
 * What the partner sheets need from a League: each Team's two Players and who leaves at the close, who could be the
 * new partner, and whether "at the close" is on offer.
 *
 * The new partner: an unpaired Player in the League, or a member of the Club not in it, as the API allows. Not anyone
 * in a request to join it still waiting, as the one asking or the partner named: the API refuses them
 * (`in-a-request`).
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
  /** The Player in this League; none once they've left it. */
  const participant = (playerId: string): League["participants"][number] | undefined =>
    league.participants.find((candidate) => candidate.playerId === playerId);
  /** A Team as the swap shows it: its Players' names and genders, and who's leaving at the close. */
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
  /** Who leaves the Team at the close; null when nobody does. */
  const leaverName = (teamId: string): string | null => {
    const leaving = team(teamId).leavingPlayerId;
    return leaving ? (participant(leaving)?.name ?? "") : null;
  };
  return {
    team,
    sheet: { candidates, mixed: league.type === "DoublesMix", atClose },
    leavingBadge: (teamId: string): ReactNode => {
      const name = leaverName(teamId);
      return name !== null && <Badge tone="warning">{`${name} leaves at the close`}</Badge>;
    },
    leavingLine: (teamId: string) => {
      const players = team(teamId).players;
      const name = leaverName(teamId);
      const teamName = players.map((player) => player.name).join(" & ");
      return name ? `${name} leaves ${teamName}` : teamName;
    },
  };
}
