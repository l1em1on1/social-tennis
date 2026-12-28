import { gameWords, subWords } from "./game";

const settled = "Everything is settled: your manager closes it next.";
const side = (names: string[]): string => names.join(" & ");

export const gameListWords = {
  confirm: { title: "To confirm", label: "Scores to confirm" },
  play: { title: "To play", label: "Games to play" },
  arrange: { title: "To arrange", label: "Games to arrange" },
  results: { title: "Results", label: "Your results" },
  standingIn: { title: "Standing in", label: "Games you're standing in for" },
  forPlayer: (name: string) => `For ${name}`,
  playingForYou: (name: string) => `${name} is playing for you`,
  substitute: ({ name, replaced }: { name: string; replaced: string }) => `${name}, ${subWords.subFor(replaced)}`,
  withPartners: (names: string[]) => `With ${side(names)}`,
  opponents: side,
  won: "Won",
  lost: "Lost",
  retired: " (retired)",
  arrangeGame: "Arrange game",
  against: (names: string[]) => ` v ${side(names)}`,
  division: (number: number) => `Division ${number}`,
  games: "Games",
  divisionGames: (number: number) => `Division ${number} Games`,
  notPlayedYet: "Not played yet",
  ladder: "Ladder",
  offLadder: "Not on the ladder",
  offLadderHint: "You're not on the ladder this Stage. Ask the manager if that's a mistake.",
  playBy: (stage: number) => `${gameWords.stage(stage)} · play by`,
  leagueDeadline: ({ league, date }: { league: string; date: string }) => `${league} · play by ${date}`,
  heldUp: (name: string) => `${name}: Stage held up`,
  ended: ({ name, stage, date }: { name: string; stage: number; date: string }) =>
    `${name}: ${gameWords.stage(stage)} ended on ${date} and is held up`,
  waiting: "See what's waiting",
  settled,
  holdReasons: ({ unscored, queried, ties, partners }: { unscored: number; queried: number; ties: number; partners: number }) =>
    unscored > 0 || ties > 0 || partners > 0 || queried > 0
      ? `${[
          unscored > 0 && `${unscored} ${unscored === 1 ? "game has" : "games have"} no score`,
          queried > 0 && `${queried} ${queried === 1 ? "score isn't" : "scores aren't"} agreed`,
          ties > 0 && `${ties} ${ties === 1 ? "tie decides" : "ties decide"} who moves`,
          partners > 0 && `${partners} ${partners === 1 ? "team needs" : "teams need"} a new partner`,
        ]
          .filter((reason): reason is string => Boolean(reason))
          // "A, and B", or "A, B, and C".
          .reduce(
            (list, reason, index, all) => (index === 0 ? reason : `${list}${index === all.length - 1 ? ", and " : ", "}${reason}`),
            "",
          )
          .replace(/^./, (first) => first.toUpperCase())}. Your manager settles them; scores stay editable until it closes.`
      : settled,
};
