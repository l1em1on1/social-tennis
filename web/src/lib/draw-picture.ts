import { formatDayWithYear } from "@/lib/dates";
import { type DrawPlace, courtLabel, nameInDraw, scoreText, type SocialDraw, type SocialWeekStatus } from "@/lib/social";
import { hhmm } from "@/lib/times";

export interface PicturedGame {
  court: string;
  side1: string[];
  side2: string[];
  score: string | null;
  winner: 1 | 2 | null;
}

/** What a shared picture of a week's draw says: names, courts, times and scores, and nothing else the draw knows. */
export interface PicturedDraw {
  title: string;
  when: string;
  rounds: { round: number; time: string; games: PicturedGame[] }[];
}

const names = (side: readonly DrawPlace[]): string[] => side.map(nameInDraw);

interface DrawnWeek {
  socialName: string;
  date: string;
  startTime: string;
  endTime: string;
  status: SocialWeekStatus;
  draw: Pick<SocialDraw, "rounds"> | null;
}

/** Null before there's a game to show, and on a week that's off, which keeps its draw though nobody plays it. */
export function pictureOf(week: DrawnWeek): PicturedDraw | null {
  if (week.status === "Cancelled") return null;
  const rounds = (week.draw?.rounds ?? [])
    .filter((round) => round.games.length > 0)
    .map((round) => ({
      round: round.round,
      time: hhmm(round.startTime),
      games: round.games.map((game): PicturedGame => {
        const lead = game.score ? game.score.side1 - game.score.side2 : 0;
        return {
          court: courtLabel(game),
          side1: names(game.side1),
          side2: names(game.side2),
          score: game.score && scoreText(game.score),
          winner: lead > 0 ? 1 : lead < 0 ? 2 : null,
        };
      }),
    }));
  if (rounds.length === 0) return null;
  const when = `${formatDayWithYear(week.date)} · ${hhmm(week.startTime)}–${hhmm(week.endTime)}`;
  return { title: week.socialName, when, rounds };
}
