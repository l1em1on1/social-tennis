import type { ReactNode } from "react";
import Link from "next/link";
import { DoneState } from "@/components/ui/states";
import { formatDate } from "@/lib/dates";
import { andList } from "@/lib/list";
import { describeStanding } from "@/lib/ordinal";
import { names, teamsOf, type Division, type Ladder } from "./teams";

/** The Acting Player's place on the ladder, or why they have none. */
export function YourPlace({
  ladder,
  stageEnd,
  player,
}: {
  ladder: Ladder;
  stageEnd: string;
  player: { id: string; name: string } | null;
}): ReactNode {
  if (!player) return null;
  const mine = ladder.divisions.find((division) => teamsOf(division.competitors, player.id).length > 0);
  if (mine) {
    return (
      <DoneState tone="accent">
        {ladder.ended ? (
          <Finished division={mine} playerId={player.id} />
        ) : (
          <Opponents division={mine} playerId={player.id} foursomes={ladder.type === "Foursomes"} stageEnd={stageEnd} />
        )}
      </DoneState>
    );
  }
  // The API lets in a login with any of its Players in the League, and says which; the Acting Player may be another of
  // them (a parent switched to a child who isn't in it), or a Manager is looking.
  return ladder.yourPlayerIds.includes(player.id) ? (
    <DoneState>
      {player.name} {ladder.ended ? "wasn't on the ladder for the last Stage" : "isn't on the ladder this Stage"}. If that&apos;s a mistake,
      ask the manager.
    </DoneState>
  ) : (
    <DoneState>
      {player.name} isn&apos;t in this league.{" "}
      <Link href="/leagues" className="font-medium text-accent underline">
        See {player.name}&apos;s leagues
      </Link>
    </DoneState>
  );
}

function Finished({ division, playerId }: { division: Division; playerId: string }): ReactNode {
  const myTeams = teamsOf(division.competitors, playerId);
  // Before a Score, everyone's level.
  const standing = division.standings.some(({ played }) => played > 0)
    ? division.standings.find(({ teamId }) => myTeams.includes(teamId))
    : undefined;
  return standing ? (
    <>
      You finished <strong>{describeStanding({ ...standing, of: division.standings.length })}</strong> in Division {division.number}.
    </>
  ) : (
    <>
      You were in <strong>Division {division.number}</strong>.
    </>
  );
}

function Opponents({
  division,
  playerId,
  foursomes,
  stageEnd,
}: {
  division: Division;
  playerId: string;
  foursomes: boolean;
  stageEnd: string;
}): ReactNode {
  const myTeams = teamsOf(division.competitors, playerId);
  const opponents = andList(division.competitors.filter(({ teamId }) => !myTeams.includes(teamId)).map(names));
  return (
    <>
      You&apos;re in <strong>Division {division.number}</strong>.{" "}
      {foursomes ? (
        <>
          You play 3 games with and against <strong>{opponents}</strong> by {formatDate(stageEnd)}: arrange each game between the four of
          you.
        </>
      ) : (
        <>
          You play <strong>{opponents}</strong> by {formatDate(stageEnd)}: arrange each game between you.
        </>
      )}
    </>
  );
}
