import type { ReactElement } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { HeldUpNotice, PlayerGames, PlayerLeagueCard, StandingInGames } from "./player-league-games";
import { arrangeWords, gameStatusWords } from "@/words/game";

type Schemas = components["schemas"];

const set = (first: number, second: number): Schemas["SetScore"] => ({
  first,
  second,
  firstTiebreak: null,
  secondTiebreak: null,
  matchTiebreak: false,
});
const game = (gameId: string, opponents: string[], extra: Partial<Schemas["PlayerGame"]> = {}): Schemas["PlayerGame"] => ({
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
  withdrawn: false,
  ...extra,
});

const YOU = "00000000-0000-4000-8000-0000000000a1";

/** Listed first: its deadline is sooner. */
const winterSingles = {
  leagueId: "00000000-0000-4000-8000-000000000001",
  leagueName: "Winter Singles",
  clubName: "Riverside Tennis Club",
  stage: { number: 2, startDate: "2026-11-01", endDate: "2026-11-30" },
  division: 3,
  standing: { rank: 3, tied: false, of: 5 },
  heldUp: false,
  unscoredGames: 4,
  openTies: 0,
  partnersLeaving: 0,
  queriedScores: 0,
  games: [
    game("g1", ["Dev Shah"], { date: "2026-11-21", startTime: "19:00:00", court: "Court 2" }),
    // Won from Side 2: shown with the Player's games first.
    game("g2", ["Ravi Rao"], { yourSide: 2, date: "2026-11-12", score: { winner: 2, retired: false, sets: [set(4, 6), set(3, 6)] } }),
    game("g3", ["Liam Moss"]),
  ],
};

const mixedDoubles = {
  ...winterSingles,
  leagueId: "00000000-0000-4000-8000-000000000002",
  leagueName: "Mixed Doubles",
  stage: { number: 1, startDate: "2026-11-05", endDate: "2026-12-04" },
  division: 1,
  standing: { rank: 2, tied: true, of: 4 },
  games: [
    // On the same day as Winter Singles' Game with Dev: with no start time, it comes first.
    game("g4", ["Cara Diaz", "Ed Fox"], { partners: ["Anna Price"], date: "2026-11-21" }),
    // Its day has passed, and nobody has entered the score.
    game("g5", ["Bea Moss", "Tom Hill"], { partners: ["Anna Price"], date: "2026-11-14", startTime: "18:00:00" }),
    game("g6", ["Jo Bell", "Kit Lane"], { partners: ["Anna Price"] }),
    game("g7", ["Gus Ray", "Ivy Ray"], { partners: ["Anna Price"], notPlayed: true }),
  ],
};

const meta = {
  title: "Home/PlayerLeagueGames",
  component: PlayerGames,
  args: { playerId: YOU, leagues: [winterSingles, mixedDoubles] },
  // Spaced as Home spaces its cards.
  decorators: [
    (Story) => (
      <div className="flex flex-col gap-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlayerGames>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwoLeagues: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const dated = within(canvas.getByRole("list", { name: "Games to play" })).getAllByRole("listitem");
    await expect(dated).toHaveLength(3);
    await expect(dated[0]).toHaveTextContent(
      `With Anna Price v Bea Moss & Tom Hill${gameStatusWords.pending}Mixed Doubles${arrangeWords.agreedFor("Sat 14 Nov, 18:00")}`,
    );
    await expect(dated[1]).toHaveTextContent(
      `With Anna Price v Cara Diaz & Ed Fox${gameStatusWords.pending}Mixed Doubles${arrangeWords.agreedFor("Sat 21 Nov")}`,
    );
    await expect(dated[2]).toHaveTextContent(
      `v Dev Shah${gameStatusWords.pending}Winter Singles${arrangeWords.agreedFor("Sat 21 Nov, 19:00 · Court 2")}`,
    );
    const toPlay = canvas.getByRole("region", { name: "To play" });
    await expect(within(toPlay).getByRole("link", { name: "Enter score v Bea Moss & Tom Hill" })).toHaveAttribute(
      "href",
      "/games/g5/score",
    );

    const toArrange = within(canvas.getByRole("list", { name: "Games to arrange" })).getAllByRole("listitem");
    await expect(toArrange).toHaveLength(2);
    await expect(toArrange[0]).toHaveTextContent(`v Liam Moss${gameStatusWords.pending}Winter Singles`);
    await expect(toArrange[1]).toHaveTextContent(`With Anna Price v Jo Bell & Kit Lane${gameStatusWords.pending}Mixed Doubles`);
    await expect(within(toArrange[0]).getByRole("link")).toHaveAttribute("href", "/games/g3");
    const noDate = canvas.getByRole("region", { name: "To arrange" });
    await expect(within(noDate).getByRole("link", { name: "Arrange game v Liam Moss" })).toHaveAttribute("href", "/games/g3");

    const results = canvas.getByRole("region", { name: "Results" });
    const over = within(results).getAllByRole("listitem");
    await expect(over).toHaveLength(2);
    await expect(over[0]).toHaveTextContent(`v Ravi Rao${gameStatusWords.played}Winter SinglesWon 6–4 6–3`);
    await expect(over[1]).toHaveTextContent(`With Anna Price v Gus Ray & Ivy Ray${gameStatusWords.void}Mixed Doubles`);
    await expect(within(results).queryByRole("link", { name: /Enter|Arrange/ })).toBeNull();
  },
};

export const NothingAgreedYet: Story = {
  args: {
    leagues: [
      { ...winterSingles, standing: null, games: [game("g1", ["Dev Shah"]), game("g3", ["Liam Moss"])] },
      { ...mixedDoubles, standing: null, games: [game("g6", ["Jo Bell", "Kit Lane"], { partners: ["Anna Price"] })] },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("region", { name: /To play|Results/ })).toBeNull();
    const toArrange = within(canvas.getByRole("list", { name: "Games to arrange" })).getAllByRole("listitem");
    await expect(toArrange).toHaveLength(3);
    await expect(toArrange[0]).toHaveTextContent(`v Dev Shah${gameStatusWords.pending}Winter Singles`);
    await expect(toArrange[1]).toHaveTextContent(`v Liam Moss${gameStatusWords.pending}Winter Singles`);
    await expect(toArrange[2]).toHaveTextContent(`With Anna Price v Jo Bell & Kit Lane${gameStatusWords.pending}Mixed Doubles`);
    await expect(canvas.queryByRole("link", { name: /Enter/ })).toBeNull();
  },
};

export const OpponentWithdrew: Story = {
  args: { leagues: [{ ...winterSingles, games: [game("g1", ["Dev Shah"], { withdrawn: true }), game("g3", ["Liam Moss"])] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Your results" })).toHaveTextContent(
      new RegExp(`^v Dev Shah${gameStatusWords.withdrawn}Winter Singles$`),
    );
    await expect(canvas.getByRole("link", { name: "v Dev Shah" })).toHaveAttribute("href", "/games/g1");
    await expect(canvas.getByRole("link", { name: "Arrange game" })).toHaveAttribute("href", "/games/g3");
  },
};

export const AllScored: Story = {
  args: { leagues: [{ ...winterSingles, games: [winterSingles.games[1]] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Your results" })).toHaveTextContent("Won 6–4 6–3");
    await expect(canvas.queryByRole("region", { name: /To play|To arrange/ })).toBeNull();
    await expect(canvas.queryByRole("link", { name: /Enter|Arrange/ })).toBeNull();
  },
};

export const WithSubs: Story = {
  args: {
    leagues: [
      {
        ...winterSingles,
        games: [
          game("g6", ["Dev Shah"], { substitutes: [{ name: "Sam Lee", subForPlayerId: YOU, subFor: "Alex Hart" }] }),
          game("g7", ["Ravi Rao"], {
            substitutes: [{ name: "Nia Patel", subForPlayerId: "00000000-0000-4000-8000-0000000000b2", subFor: "Ravi Rao" }],
          }),
        ],
      },
    ],
  },
  play: async ({ canvas }) => {
    const games = within(canvas.getByRole("list", { name: "Games to arrange" })).getAllByRole("listitem");
    await expect(games[0]).toHaveTextContent(`v Dev Shah${gameStatusWords.pending}Sam Lee is playing for you`);
    await expect(games[1]).toHaveTextContent(`v Ravi Rao${gameStatusWords.pending}Nia Patel, sub for Ravi Rao`);
    // Only the second is the Player's to arrange and score, so the button needn't say which.
    await expect(canvas.getByRole("link", { name: "Arrange game" })).toHaveAttribute("href", "/games/g7");
  },
};

export const StandingInTheDivision: Story = {
  render: () => <PlayerLeagueCard league={winterSingles} />,
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region", { name: "Winter Singles" });
    await expect(card).toHaveTextContent("Division 3 · 3rd of 5");
    await expect(card).toHaveTextContent("Stage 2 · play by 30 Nov 2026");
    await expect(within(card).getByRole("link", { name: "Ladder" })).toHaveAttribute(
      "href",
      "/leagues/00000000-0000-4000-8000-000000000001",
    );
  },
};

export const StandingShared: Story = {
  render: () => <PlayerLeagueCard league={mixedDoubles} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Mixed Doubles" })).toHaveTextContent("Division 1 · =2nd of 4");
  },
};

export const NoStandingYet: Story = {
  render: () => <PlayerLeagueCard league={{ ...winterSingles, standing: null }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Division 3")).toBeVisible();
  },
};

export const OffTheLadder: Story = {
  render: () => <PlayerLeagueCard league={{ ...winterSingles, division: null, standing: null, games: [] }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/not on the ladder this Stage/)).toBeVisible();
  },
};

export const HeldUp: Story = {
  render: () => {
    const league = { ...winterSingles, heldUp: true, unscoredGames: 2, openTies: 1 };
    return (
      <>
        <HeldUpNotice league={league} />
        <PlayerLeagueCard league={league} />
      </>
    );
  },
  play: async ({ canvas }) => {
    const notice = canvas.getByRole("region", { name: "Winter Singles: Stage held up" });
    await expect(notice).toHaveTextContent(
      "Winter Singles: Stage 2 ended on 30 Nov 2026 and is held up2 games have no score, and 1 tie decides who moves.",
    );
    await expect(within(notice).getByRole("link", { name: "See what's waiting" })).toHaveAttribute(
      "href",
      "/leagues/00000000-0000-4000-8000-000000000001",
    );
  },
};

export const HeldUpOnANewPartner: Story = {
  render: () => <HeldUpNotice league={{ ...winterSingles, heldUp: true, unscoredGames: 1, openTies: 1, partnersLeaving: 1 }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent(
      "1 game has no score, 1 tie decides who moves, and 1 team needs a new partner. Your manager settles them",
    );
  },
};

const scored = (
  confirmation: "Waiting" | "Queried",
  askedSide: number,
  turn: Schemas["ScoreTurn"] | null,
): Partial<Schemas["PlayerGame"]> => ({
  turn,
  score: { winner: 2, retired: false, sets: [set(4, 6)], confirmation, askedSide },
});

export const ToConfirm: Story = {
  render: () => (
    <PlayerGames
      playerId={YOU}
      leagues={[
        {
          ...winterSingles,
          games: [
            game("asked", ["Vic Kaye"], scored("Waiting", 1, "Answer")),
            game("queried", ["Wes Lane"], scored("Queried", 2, "Decide")),
            game("theirs", ["Xan Moss"], scored("Waiting", 2, null)),
            game("yours", ["Yan Neal"], scored("Queried", 1, "Reconsider")),
          ],
        },
      ]}
    />
  ),
  play: async ({ canvas }) => {
    const toConfirm = within(canvas.getByRole("list", { name: "Scores to confirm" })).getAllByRole("listitem");
    await expect(toConfirm.map((item) => item.textContent)).toEqual([
      expect.stringContaining(gameStatusWords.confirm),
      expect.stringContaining(gameStatusWords.queried),
    ]);
    await expect(within(canvas.getByRole("list", { name: "Your results" })).getAllByRole("listitem")).toHaveLength(2);
  },
};

export const HeldUpOnAQueriedScore: Story = {
  render: () => <HeldUpNotice league={{ ...winterSingles, heldUp: true, unscoredGames: 0, openTies: 0, queriedScores: 1 }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("1 score isn't agreed. Your manager settles them");
  },
};

export const HeldUpSettled: Story = {
  render: () => <HeldUpNotice league={{ ...winterSingles, heldUp: true, unscoredGames: 0, openTies: 0 }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Everything is settled: your manager closes it next.");
  },
};

const standing = (gameId: string, extra: Partial<Schemas["StandingInGame"]> = {}): Schemas["StandingInGame"] => ({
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
  withdrawn: false,
  ...extra,
});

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
    await expect(games[0]).toHaveTextContent("With Anna Price v Cara Diaz & Ed Fox");
    await expect(games[0]).toHaveTextContent("For Alex HartSummer Doubles · play by 4 Dec 2026");
    await expect(games[1]).toHaveTextContent(`v Dev Shah${gameStatusWords.played}For Bea MossSummer Doubles · play by 4 Dec 2026Won 6–2`);
    await expect(within(games[0]).getByRole("link")).toHaveAttribute("href", "/games/g8");
    await expect(canvas.getByRole("link", { name: "Enter score" })).toHaveAttribute("href", "/games/g8/score");
  },
};

const standingInCard = (extra: Partial<Schemas["StandingInGame"]>): ReactElement => (
  <StandingInGames games={[standing("g10", { ...extra, partners: [], opponents: ["Dev Shah"] })]} />
);

export const StandingInToConfirm: Story = {
  render: () => standingInCard(scored("Waiting", 1, "Answer")),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Standing in" })).toHaveClass("border-warning");
    await expect(canvas.getByRole("listitem")).toHaveTextContent(gameStatusWords.confirm);
  },
};

export const StandingInForThemToConfirm: Story = {
  render: () => standingInCard(scored("Waiting", 2, null)),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Standing in" })).not.toHaveClass("border-warning");
  },
};
