import { ladderWords as words } from "@/words/ladder";
import { leagueWords } from "@/words/leagues";
import type { ReactNode } from "react";
import { DivisionGames } from "@/components/division-games";
import { StandingsTable } from "@/components/standings-table";
import { TieMarkForm, describePlayersTie, markedOtherWay } from "@/components/tie-mark-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cx } from "@/lib/cx";
import { labelledSide, regularsThen, sideNames, sidesOf } from "@/lib/league";
import { formatSets } from "@/lib/score";
import { teamName, teamsOf, type Division, type Ladder } from "./teams";

export function DivisionCard({
  ladder,
  division,
  playerId,
}: {
  ladder: Ladder;
  division: Division;
  /** The Acting Player, who may not be in this League. */
  playerId: string | undefined;
}): ReactNode {
  const myTeams = teamsOf(division.competitors, playerId);
  const ours = myTeams.length > 0;
  const nameOf = (teamId: string): string => teamName(division.competitors, teamId);
  const playersOf = (teamId: string): string[] =>
    division.competitors.find((competitor) => competitor.teamId === teamId)?.players.map((player) => player.name) ?? [];
  const divisionNames = Object.fromEntries(division.competitors.map(({ teamId }) => [teamId, nameOf(teamId)]));
  return (
    <Card
      title={leagueWords.division(division.number)}
      aria-label={leagueWords.division(division.number)}
      aside={ours ? <Badge tone="accent">{words.you}</Badge> : undefined}
      className={cx(ours && "border-2 border-accent")}
    >
      <StandingsTable
        number={division.number}
        foursomes={ladder.type === "Foursomes" ? { gameNotPlayed: division.games.some((game) => game.notPlayed) } : undefined}
        standings={division.standings}
        names={divisionNames}
        mine={myTeams}
        withdrawn={division.competitors.filter((competitor) => competitor.withdrawn).map((competitor) => competitor.teamId)}
      />
      {division.playersTies.map((playersTie) =>
        // Once the League has ended, nothing more is said: it reads as it closed.
        ours && playerId && !ladder.ended ? (
          <div key={playersTie.place} className="mt-3">
            <TieMarkForm
              leagueId={ladder.id}
              playerId={playerId}
              division={division.number}
              tie={playersTie}
              names={divisionNames}
              otherWay={markedOtherWay(playersTie, division.playersTies)}
            />
          </div>
        ) : (
          <p key={playersTie.place} className="mt-2 text-sm">
            {describePlayersTie(playersTie, divisionNames)}
          </p>
        ),
      )}
      <DivisionGames
        division={division.number}
        games={division.games.map((game) => ({
          ...game,
          sides: sideNames(game, regularsThen(game, nameOf, playersOf), myTeams),
          ours: sidesOf(game)
            .flat()
            .some((teamId) => myTeams.includes(teamId)),
          withdrawn: division.competitors.some((competitor) => competitor.withdrawn && sidesOf(game).flat().includes(competitor.teamId)),
          // From the side named first: a Foursomes Player's own pair may be Side 2.
          result: game.score && formatSets(game.score.sets, labelledSide(game, myTeams)),
        }))}
      />
    </Card>
  );
}
