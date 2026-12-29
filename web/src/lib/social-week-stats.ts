import { compareDrawNames, drawPlaceKey, type DrawPlace, type SocialDraw } from "./social";

type Scores = {
  wins: number;
  draws: number;
  losses: number;
  gamesFor: number;
  gamesAgainst: number;
};

type RecordOfPlay = Scores & { place: DrawPlace };
type WeekStats = RecordOfPlay & { played: number; difference: number };

export function withSocialTotals<T extends Scores>(row: T): T & { played: number; difference: number } {
  return {
    ...row,
    played: row.wins + row.draws + row.losses,
    difference: row.gamesFor - row.gamesAgainst,
  };
}

/** Read each game's actual sides. A later replacement can hold the same place on the board. */
export function socialWeekStats(draw: SocialDraw): WeekStats[] {
  const rows = new Map<string, RecordOfPlay>();

  function count(side: DrawPlace[], scored: number, conceded: number): void {
    for (const recorded of side) {
      const place = recorded.credit ? { ...recorded, ...recorded.credit, guest: false } : recorded;
      const key = drawPlaceKey(place);
      const row = rows.get(key) ?? { place, wins: 0, draws: 0, losses: 0, gamesFor: 0, gamesAgainst: 0 };
      if (scored > conceded) row.wins++;
      else if (scored < conceded) row.losses++;
      else row.draws++;
      row.gamesFor += scored;
      row.gamesAgainst += conceded;
      rows.set(key, row);
    }
  }

  for (const round of draw.rounds) {
    for (const { score, side1, side2 } of round.games) {
      if (!score || !side1.length || !side2.length || [...side1, ...side2].some((place) => place.empty)) continue;
      count(side1, score.side1, score.side2);
      count(side2, score.side2, score.side1);
    }
  }
  return [...rows.values()]
    .map(withSocialTotals)
    .sort((a, b) => b.wins - a.wins || b.difference - a.difference || compareDrawNames(a.place, b.place));
}
