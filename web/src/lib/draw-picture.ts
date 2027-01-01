import { type DrawPlace, courtLabel, nameInDraw, scoreText, type SocialDraw } from "@/lib/social";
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

/** Null before there's a game to show. */
export function pictureOf(title: string, when: string, draw: Pick<SocialDraw, "rounds"> | null): PicturedDraw | null {
  const rounds = (draw?.rounds ?? [])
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
  return rounds.length > 0 ? { title, when, rounds } : null;
}
