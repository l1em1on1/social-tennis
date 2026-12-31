import { ladderWords as words } from "@/words/ladder";
import type { ReactNode } from "react";
import Link from "next/link";
import { DoneState } from "@/components/ui/states";
import { formatDate } from "@/lib/dates";
import { andList } from "@/lib/list";
import { describeStanding } from "@/words/ordinal";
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
    <DoneState>{words.missing({ name: player.name, ended: ladder.ended })}</DoneState>
  ) : (
    <DoneState>
      {words.notJoined(player.name)}{" "}
      <Link href="/leagues" className="font-medium text-accent underline">
        {words.seeLeagues(player.name)}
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
  return standing
    ? words.finished({ place: describeStanding({ ...standing, of: division.standings.length }), division: division.number })
    : words.was(division.number);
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
  return words.play({ division: division.number, foursomes, opponents, end: formatDate(stageEnd) });
}
