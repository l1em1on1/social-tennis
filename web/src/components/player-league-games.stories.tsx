import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { HeldUpNotice, PlayerLeagueGames, StandingInGames } from "./player-league-games";

const set = (first: number, second: number) => ({ first, second, firstTiebreak: null, secondTiebreak: null, matchTiebreak: false });
const game = (gameId: string, opponents: string[], extra: Record<string, unknown> = {}) => ({
  gameId,
  yourSide: 1,
  partners: [],
  opponents,
  score: null,
  notPlayed: false,
  date: null,
  startTime: null,
  court: null,
  substitutes: [],
  ...extra,
});

/** The Player the page is for. */
const YOU = "00000000-0000-4000-8000-0000000000a1";

const meta = {
  title: "Home/PlayerLeagueGames",
  component: PlayerLeagueGames,
  args: {
    playerId: YOU,
    league: {
      leagueId: "00000000-0000-4000-8000-000000000001",
      leagueName: "Winter Singles",
      clubName: "Riverside Tennis Club",
      stage: { number: 2, startDate: "2026-11-05", endDate: "2026-12-04" },
      division: 3,
      heldUp: false,
      unscoredGames: 4,
      openTies: 0,
      partnersLeaving: 0,
      games: [
        game("g1", ["Dev Shah"]),
        // Won from Side 2: shown with the Player's games first.
        game("g2", ["Ravi Rao"], { yourSide: 2, score: { winner: 2, retired: false, sets: [set(4, 6), set(3, 6)] } }),
        game("g3", ["Liam Moss"], { notPlayed: true }),
      ],
    },
  },
} satisfies Meta<typeof PlayerLeagueGames>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Mid-Stage: one Game to play, one won, one not played, and the deadline. */
export const MidStage: Story = {
  play: async ({ canvas }) => {
    const games = within(canvas.getByRole("list", { name: "Your games in Winter Singles" })).getAllByRole("listitem");
    await expect(games[0]).toHaveTextContent("v Dev ShahScore needed");
    await expect(games[1]).toHaveTextContent("v Ravi RaoWon 6–4 6–3Played");
    await expect(games[2]).toHaveTextContent("v Liam MossVoid");
    await expect(canvas.getByText(/play by/)).toHaveTextContent("Stage 2 · play by 4 Dec 2026");
    // The one Game owing a Score goes straight to its entry.
    await expect(canvas.getByRole("link", { name: "Enter score" })).toHaveAttribute("href", "/games/g1/score");
  },
};

/** Every Game scored: nothing to enter, just the ladder. */
export const AllScored: Story = {
  args: { league: { ...meta.args.league, games: [meta.args.league.games[1]] } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link", { name: /Enter/ })).toBeNull();
    await expect(canvas.getByRole("link", { name: "Ladder" })).toBeVisible();
  },
};

/** Past the deadline with things unsettled: held up, and on what, above the card as on Home. */
export const HeldUp: Story = {
  args: { league: { ...meta.args.league, heldUp: true, unscoredGames: 2, openTies: 1 } },
  render: (args) => (
    <div className="flex flex-col gap-3">
      <HeldUpNotice league={args.league} />
      <PlayerLeagueGames league={args.league} playerId={args.playerId} />
    </div>
  ),
  play: async ({ canvas }) => {
    const notice = canvas.getByRole("region", { name: "Winter Singles: Stage held up" });
    await expect(notice).toHaveTextContent(
      "Winter Singles: Stage 2 ended on 4 Dec 2026 and is held up2 games have no score, and 1 tie decides who moves.",
    );
    await expect(within(notice).getByRole("link", { name: "See what's waiting" })).toHaveAttribute(
      "href",
      "/leagues/00000000-0000-4000-8000-000000000001",
    );
  },
};

/** Held up on a doubles partner leaving at the close too (#21 part 4): the manager names the new partner. */
export const HeldUpOnANewPartner: Story = {
  args: { league: { ...meta.args.league, heldUp: true, unscoredGames: 1, openTies: 1, partnersLeaving: 1 } },
  render: (args) => <HeldUpNotice league={args.league} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent(
      "1 game has no score, 1 tie decides who moves, and 1 team needs a new partner. Your manager settles them",
    );
  },
};

/** Held up with nothing left to settle: the manager closes it next. */
export const HeldUpSettled: Story = {
  args: { league: { ...meta.args.league, heldUp: true, unscoredGames: 0, openTies: 0 } },
  render: (args) => <HeldUpNotice league={args.league} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Everything is settled: your manager closes it next.");
  },
};

/** Doubles: the partner, and both opponents; two Games to score open the first's Match screen. */
export const Doubles: Story = {
  args: {
    league: {
      ...meta.args.league,
      leagueName: "Mixed Doubles",
      games: [
        game("g4", ["Cara Diaz", "Ed Fox"], { partners: ["Anna Price"] }),
        game("g5", ["Anna Price", "Ed Fox"], { partners: ["Cara Diaz"] }),
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")[0]).toHaveTextContent("With Anna Price v Cara Diaz & Ed Fox");
    await expect(canvas.getByRole("link", { name: "Enter a score" })).toHaveAttribute("href", "/games/g4");
  },
};

/** In the League but left off this Stage's ladder. */
export const OffTheLadder: Story = {
  args: { league: { ...meta.args.league, division: null, games: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/not on the ladder this Stage/)).toBeVisible();
  },
};

/**
 * Subs (#11): one plays for the Player, so that Game isn't theirs to score;
 * another plays for an opponent, named as a sub for them.
 */
export const WithSubs: Story = {
  args: {
    league: {
      ...meta.args.league,
      games: [
        game("g6", ["Dev Shah"], { substitutes: [{ name: "Sam Lee", subForPlayerId: YOU, subFor: "Alex Hart" }] }),
        game("g7", ["Ravi Rao"], {
          substitutes: [{ name: "Nia Patel", subForPlayerId: "00000000-0000-4000-8000-0000000000b2", subFor: "Ravi Rao" }],
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    const games = within(canvas.getByRole("list", { name: "Your games in Winter Singles" })).getAllByRole("listitem");
    await expect(games[0]).toHaveTextContent("v Dev ShahSam Lee is playing for you");
    await expect(games[1]).toHaveTextContent("v Ravi RaoNia Patel, sub for Ravi Rao");
    // Only the second is the Player's to score.
    await expect(canvas.getByRole("link", { name: "Enter score" })).toHaveAttribute("href", "/games/g7/score");
  },
};

const standing = (gameId: string, extra: Record<string, unknown> = {}) => ({
  gameId,
  leagueId: "00000000-0000-4000-8000-000000000003",
  leagueName: "Summer Doubles",
  clubName: "Riverside Tennis Club",
  stage: { number: 1, startDate: "2026-11-05", endDate: "2026-12-04" },
  yourSide: 1,
  subForPlayerId: "00000000-0000-4000-8000-0000000000b3",
  subFor: "Alex Hart",
  partners: ["Anna Price"],
  opponents: ["Cara Diaz", "Ed Fox"],
  score: null,
  notPlayed: false,
  date: null,
  startTime: null,
  court: null,
  ...extra,
});

/** Standing in as a sub (#11): the Game, whom for and in which League, and its score to enter. */
export const StandingIn: Story = {
  render: () => (
    <StandingInGames
      games={[
        standing("g8", { date: "2026-11-28", startTime: "18:30:00", court: "Court 2" }),
        standing("g9", {
          subFor: "Bea Moss",
          partners: [],
          opponents: ["Dev Shah"],
          score: { winner: 1, retired: false, sets: [set(6, 2)] },
        }),
      ]}
    />
  ),
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region", { name: "Standing in" });
    const games = within(card).getAllByRole("listitem");
    await expect(games[0]).toHaveTextContent("For Alex Hart: with Anna Price v Cara Diaz & Ed Fox");
    await expect(games[0]).toHaveTextContent("Summer Doubles · play by 4 Dec 2026");
    await expect(games[1]).toHaveTextContent("For Bea Moss: v Dev ShahSummer Doubles · play by 4 Dec 2026Won 6–2");
    await expect(within(games[0]).getByRole("link")).toHaveAttribute("href", "/games/g8");
    await expect(canvas.getByRole("link", { name: "Enter score" })).toHaveAttribute("href", "/games/g8/score");
  },
};
