import { ErrorState } from "@/components/ui/states";
import { scoreText, sideNames, type SocialDraw } from "@/lib/social";
import { notices, type Query } from "@/lib/writes/core";

/**
 * What a score put in, or a game added, says (#16, PR 7), back on the week's page it came from: its managers', or its
 * members' (#288, ADR-0042). `scoreSocialGame` and `addSocialGame` land here, and `SocialScoreNotice` reads it on both
 * pages. Beside the sheets, which import those actions, so they can't hold it themselves.
 */

// Both sheets', for a 400: a level score in the river, and games out of range.
const LEVEL = "A river game can't end level: settle it on court, then put in the winning score.";
const GAMES = "Put in each side's games, from 0 to 99.";
// Both sheets', by the API's type.
const NO_SCORES = "This week doesn't keep scores.";
const NOT_STARTED = "This week hasn't started yet, so there's nothing to score.";
const OFF = "This week's social is off, so there's nothing to score.";
const NOT_IN_GAME = "Only someone in this game, or whoever runs the social, can put its score in.";
/** A refusal with no words of its own, such as a game the draw no longer has. */
const MOVED = "Things moved while you were looking at the draw. Have a look and try again.";

const didntSave = (description: string) => ({ title: "That score didn't save", description });

/** A game's score (#16, PR 7), with the game beside the notice: `?game=…&notice=score.saved`. */
export const socialScoreNotices = notices("score", {
  refused: {
    level: didntSave(LEVEL),
    games: didntSave(GAMES),
    "score-changed": didntSave(
      "Someone put a score in for this game while you were looking. Have a look at it, and change it if it's wrong.",
    ),
    "no-scores": didntSave(NO_SCORES),
    "session-not-started": didntSave(NOT_STARTED),
    "session-off": didntSave(OFF),
    "not-in-game": didntSave(NOT_IN_GAME),
    changed: didntSave(MOVED),
  },
  done: {
    /**
     * From the draw as it is now: "Got it! Round 2's score is in: Jo Bennett & Nia Brooks 6–4 Pat Visitor & Alex
     * Morgan." Nothing if the game, or its score, isn't there any more.
     */
    saved(draw: SocialDraw | null, gameId: unknown): string | null {
      for (const round of draw?.rounds ?? []) {
        const game = round.games.find((each) => each.id === gameId);
        if (game?.score) {
          return `Got it! Round ${Number(round.round)}'s score is in: ${sideNames(game.side1)} ${scoreText(game.score)} ${sideNames(game.side2)}.`;
        }
      }
      return null;
    },
  },
});

const notAdded = (description: string) => ({ title: "That game wasn't added", description });

/** A game added in the river, score and all (#16, PR 7). */
export const socialGameNotices = notices("game", {
  refused: {
    level: notAdded(LEVEL),
    games: notAdded(GAMES),
    game: notAdded("Pick the round and court it was played on, and who played, two a side on a doubles court."),
    "no-scores": notAdded(NO_SCORES),
    "session-not-started": notAdded(NOT_STARTED),
    "session-off": notAdded(OFF),
    "not-in-game": notAdded(NOT_IN_GAME),
    "not-in-the-draw": notAdded("Someone you picked isn't in the draw. Pick from the names in it."),
    "game-scored": notAdded("One of these players' games in that round has a score already. Change that one instead."),
    "not-the-river": notAdded("Games are added in the river only: every round of this draw is drawn already."),
    "draw-changed": notAdded("The draw changed while you were picking. Have a look and pick again."),
    "no-draw": notAdded("There's no draw for this week any more."),
    changed: notAdded(MOVED),
  },
  done: { added: "Got it! Your game's in, score and all." },
});

/** What a week's page says above its cards about a score, or a game added: that it's in, or why it isn't. */
export function SocialScoreNotice({ query, draw }: { query: Query; draw: SocialDraw | null }) {
  const notice = socialScoreNotices.read(query) ?? socialGameNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  const said = notice.code === "saved" ? notice.words(draw, query.game) : notice.words;
  if (!said) return null;
  return (
    <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
      {said}
    </p>
  );
}
