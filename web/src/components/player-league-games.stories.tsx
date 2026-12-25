import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { HeldUpNotice, PlayerGames, PlayerLeagueCard, StandingInGames } from "./player-league-games";

type Schemas = components["schemas"];

/** A set with no tiebreak, as the API gives it. */
const set = (first: number, second: number): Schemas["SetScore"] => ({
  first,
  second,
  firstTiebreak: null,
  secondTiebreak: null,
  matchTiebreak: false,
});
/** A Game not played yet, first Side the Player's, with what a story changes. */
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

/** The Player the page is for. */
const YOU = "00000000-0000-4000-8000-0000000000a1";

/** Third of five in Division 3: a Game agreed, one won, one still to arrange. Listed first: its deadline is sooner. */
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
  games: [
    game("g1", ["Dev Shah"], { date: "2026-11-21", startTime: "19:00:00", court: "Court 2" }),
    // Won from Side 2: shown with the Player's games first.
    game("g2", ["Ravi Rao"], { yourSide: 2, date: "2026-11-12", score: { winner: 2, retired: false, sets: [set(4, 6), set(3, 6)] } }),
    game("g3", ["Liam Moss"]),
  ],
};

/** Level with another Team for 2nd of 4: two Games agreed, one still to arrange, one not played. */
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

/**
 * In two Leagues: the Games to play, the soonest first whatever their League, each naming it; those still to arrange;
 * and those over, played or not. The button is for the first in its list, and says which: its score, or a day for it.
 */
export const TwoLeagues: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const dated = within(canvas.getByRole("list", { name: "Games to play" })).getAllByRole("listitem");
    await expect(dated).toHaveLength(3);
    await expect(dated[0]).toHaveTextContent("With Anna Price v Bea Moss & Tom HillScore neededMixed DoublesAgreed for Sat 14 Nov, 18:00");
    await expect(dated[1]).toHaveTextContent("With Anna Price v Cara Diaz & Ed FoxScore neededMixed DoublesAgreed for Sat 21 Nov");
    await expect(dated[2]).toHaveTextContent("v Dev ShahScore neededWinter SinglesAgreed for Sat 21 Nov, 19:00 · Court 2");
    const toPlay = canvas.getByRole("region", { name: "To play" });
    await expect(within(toPlay).getByRole("link", { name: "Enter score v Bea Moss & Tom Hill" })).toHaveAttribute(
      "href",
      "/games/g5/score",
    );

    const toArrange = within(canvas.getByRole("list", { name: "Games to arrange" })).getAllByRole("listitem");
    await expect(toArrange).toHaveLength(2);
    await expect(toArrange[0]).toHaveTextContent("v Liam MossScore neededWinter Singles");
    await expect(toArrange[1]).toHaveTextContent("With Anna Price v Jo Bell & Kit LaneScore neededMixed Doubles");
    await expect(within(toArrange[0]).getByRole("link")).toHaveAttribute("href", "/games/g3");
    const noDate = canvas.getByRole("region", { name: "To arrange" });
    await expect(within(noDate).getByRole("link", { name: "Arrange game v Liam Moss" })).toHaveAttribute("href", "/games/g3");

    const results = canvas.getByRole("region", { name: "Results" });
    const over = within(results).getAllByRole("listitem");
    await expect(over).toHaveLength(2);
    await expect(over[0]).toHaveTextContent("v Ravi RaoPlayedWinter SinglesWon 6–4 6–3");
    await expect(over[1]).toHaveTextContent("With Anna Price v Gus Ray & Ivy RayVoidMixed Doubles");
    await expect(within(results).queryByRole("link", { name: /Enter|Arrange/ })).toBeNull();
  },
};

/** Nothing agreed yet in either League: only the Games still to arrange. */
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
    await expect(toArrange[0]).toHaveTextContent("v Dev ShahScore neededWinter Singles");
    await expect(toArrange[1]).toHaveTextContent("v Liam MossScore neededWinter Singles");
    await expect(toArrange[2]).toHaveTextContent("With Anna Price v Jo Bell & Kit LaneScore neededMixed Doubles");
    await expect(canvas.queryByRole("link", { name: /Enter/ })).toBeNull();
  },
};

/**
 * Someone in a Game left the League: it can't be arranged, so it's with those over and the button passes to the next.
 * It still opens, as a score from before they left can go in.
 */
export const OpponentWithdrew: Story = {
  args: { leagues: [{ ...winterSingles, games: [game("g1", ["Dev Shah"], { withdrawn: true }), game("g3", ["Liam Moss"])] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Your results" })).toHaveTextContent(/^v Dev ShahWithdrawnWinter Singles$/);
    await expect(canvas.getByRole("link", { name: "v Dev Shah" })).toHaveAttribute("href", "/games/g1");
    await expect(canvas.getByRole("link", { name: "Arrange game" })).toHaveAttribute("href", "/games/g3");
  },
};

/** Every Game scored: nothing to arrange, and nothing to enter. */
export const AllScored: Story = {
  args: { leagues: [{ ...winterSingles, games: [winterSingles.games[1]] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Your results" })).toHaveTextContent("Won 6–4 6–3");
    await expect(canvas.queryByRole("region", { name: /To play|To arrange/ })).toBeNull();
    await expect(canvas.queryByRole("link", { name: /Enter|Arrange/ })).toBeNull();
  },
};

/**
 * Subs: one plays for the Player, so that Game isn't theirs to score; another plays for an opponent, named as a sub
 * for them.
 */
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
    await expect(games[0]).toHaveTextContent("v Dev ShahScore neededSam Lee is playing for you");
    await expect(games[1]).toHaveTextContent("v Ravi RaoScore neededNia Patel, sub for Ravi Rao");
    // Only the second is the Player's to arrange and score, so the button needn't say which.
    await expect(canvas.getByRole("link", { name: "Arrange game" })).toHaveAttribute("href", "/games/g7");
  },
};

/** A League's card: the Division with where the Player stands in it so far, and the deadline. */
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

/** Level with another Team, as the ladder's "=2": the standing is shared. */
export const StandingShared: Story = {
  render: () => <PlayerLeagueCard league={mixedDoubles} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Mixed Doubles" })).toHaveTextContent("Division 1 · =2nd of 4");
  },
};

/** No score in the Division yet: nobody has a standing, so just the Division. */
export const NoStandingYet: Story = {
  render: () => <PlayerLeagueCard league={{ ...winterSingles, standing: null }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Division 3")).toBeVisible();
  },
};

/** In the League but left off this Stage's ladder. */
export const OffTheLadder: Story = {
  render: () => <PlayerLeagueCard league={{ ...winterSingles, division: null, standing: null, games: [] }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/not on the ladder this Stage/)).toBeVisible();
  },
};

/** Past the deadline with things unsettled: held up, and on what, above the card as on Home. */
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

/** Held up on a doubles partner leaving at the close too: the manager names the new partner. */
export const HeldUpOnANewPartner: Story = {
  render: () => <HeldUpNotice league={{ ...winterSingles, heldUp: true, unscoredGames: 1, openTies: 1, partnersLeaving: 1 }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent(
      "1 game has no score, 1 tie decides who moves, and 1 team needs a new partner. Your manager settles them",
    );
  },
};

/** Held up with nothing left to settle: the manager closes it next. */
export const HeldUpSettled: Story = {
  render: () => <HeldUpNotice league={{ ...winterSingles, heldUp: true, unscoredGames: 0, openTies: 0 }} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("Everything is settled: your manager closes it next.");
  },
};

/** One the Player stands in for as a sub, not played yet, with what a story changes. */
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

/** Standing in as a sub: the Game, whom for and in which League, and its score to enter. */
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
    await expect(games[1]).toHaveTextContent("v Dev ShahPlayedFor Bea MossSummer Doubles · play by 4 Dec 2026Won 6–2");
    await expect(within(games[0]).getByRole("link")).toHaveAttribute("href", "/games/g8");
    await expect(canvas.getByRole("link", { name: "Enter score" })).toHaveAttribute("href", "/games/g8/score");
  },
};
