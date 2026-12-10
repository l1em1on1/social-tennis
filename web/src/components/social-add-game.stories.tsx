import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { addSocialGame } from "@/lib/actions";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialAddGame } from "./social-add-game";
import { SocialScoreNotice, socialGameNotices } from "./social-score-notices";
import {
  CLUB_NIGHT_COURTS,
  CLUB_NIGHT_COURTS_DRAW,
  FRIDAY_ID,
  KEPT_ROUND_DRAW,
  PLAYERS,
  RIVER_SCORED_DRAW,
  courtsOf,
} from "./social-story-data";

const meta = {
  title: "Socials/SocialAddGame",
  component: SocialAddGame,
  // Friday Mornings under way, as Alex sees it: round 1's score in, round 2 worked out.
  args: {
    socialId: FRIDAY_ID,
    date: "2026-11-20",
    manage: false,
    draw: RIVER_SCORED_DRAW,
    courts: courtsOf(1, 2),
    yours: new Set([PLAYERS.alex.id]),
  },
} satisfies Meta<typeof SocialAddGame>;
export default meta;
type Story = StoryObj<typeof meta>;
type Body = ReturnType<typeof within>;

const sheetOf = (canvasElement: HTMLElement): Body =>
  within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Add a game" }));

/**
 * A game added by picking its players (#16, PR 7): its round (the next one, to start with) and court, two a side on a
 * doubles court from the names in the draw, Alex on the first side to start with, then each side's games.
 */
export const AsAMember: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game you played" }));
    const sheet = sheetOf(canvasElement);
    await expect(sheet.getByLabelText("Round")).toHaveValue("3");
    await expect(sheet.getByLabelText("Court")).toHaveValue("1");
    const one = within(sheet.getByRole("group", { name: "One side" }));
    await expect(one.getByLabelText("First player")).toHaveDisplayValue("Alex Morgan");
    await expect(one.getByLabelText("Partner")).toBeVisible();
    await expect([...(one.getByLabelText("Partner") as HTMLSelectElement).options].map((option) => option.textContent)).toEqual([
      "Pick a player…",
      "Alex Morgan",
      "Ella Grant",
      "Nia Brooks",
      "Sam Morgan",
    ]);
    await expect(within(sheet.getByRole("group", { name: "The other side" })).getByLabelText("Games won")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Add the game" })).toBeVisible();
  },
};

/** For its managers: "Add a game", and nobody picked to start with. */
export const AsAManager: Story = {
  args: { manage: true, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game" }));
    await expect(within(sheetOf(canvasElement).getByRole("group", { name: "One side" })).getByLabelText("First player")).toHaveValue("");
  },
};

/**
 * A round with a score keeps who played it (#349 review): Pat played round 1 and has left since, and Ella has Pat's
 * place now. Picking round 1 offers Pat, as round 1 was played; round 2, Ella.
 */
export const AKeptRound: Story = {
  args: { manage: true, draw: KEPT_ROUND_DRAW, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game" }));
    const sheet = sheetOf(canvasElement);
    const options = () =>
      [...(within(sheet.getByRole("group", { name: "One side" })).getByLabelText("First player") as HTMLSelectElement).options].map(
        (option) => option.textContent,
      );
    await expect(sheet.getByLabelText("Round")).toHaveValue("2");
    await expect(options()).toContain("Ella Grant");
    await userEvent.selectOptions(sheet.getByLabelText("Round"), "Round 1");
    await expect(options()).toContain("Pat Visitor (guest)");
    await expect(options()).not.toContain("Ella Grant");
  },
};

/** A singles court beside the river: picking it asks for one a side, the courts by their numbers at the club (#352). */
export const OnASinglesCourt: Story = {
  args: { draw: { ...CLUB_NIGHT_COURTS_DRAW, roundCount: 4 }, courts: CLUB_NIGHT_COURTS, yours: new Set([PLAYERS.ella.id]) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add a game you played" }));
    const sheet = sheetOf(canvasElement);
    await userEvent.selectOptions(sheet.getByLabelText("Court"), "Court 4 · singles");
    const one = within(sheet.getByRole("group", { name: "One side" }));
    await expect(one.getByLabelText("Player")).toBeVisible();
    await expect(one.queryByLabelText("Partner")).toBeNull();
  },
};

/*
 * The real `addSocialGame` (#288, ADR-0042), with the API's reply scripted. It lands on the week's page it came from,
 * which is snapshotted from e2e, so these render what that page says above its cards, and take no snapshot.
 */
const ADD = "POST /socials/{socialId}/sessions/{date}/games";
const PAGE = `/socials/${FRIDAY_ID}/weeks/2026-11-20`;
const noSnapshot = { chromatic: { disableSnapshot: true } };

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <SocialScoreNotice query={queryOf(landed)} draw={RIVER_SCORED_DRAW} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialAddGame {...args} />
  </div>
);

/** Adds round 3's game, Alex and Sam against Nia and Ella, from the sheet. */
async function addGame({ canvas, canvasElement, userEvent }: Play, [first, second]: [string, string]) {
  await userEvent.click(canvas.getByRole("button", { name: "Add a game you played" }));
  const sheet = sheetOf(canvasElement);
  const one = within(sheet.getByRole("group", { name: "One side" }));
  const other = within(sheet.getByRole("group", { name: "The other side" }));
  await userEvent.selectOptions(one.getByLabelText("Partner"), "Sam Morgan");
  await userEvent.type(one.getByLabelText("Games won"), first);
  await userEvent.selectOptions(other.getByLabelText("First player"), "Nia Brooks");
  await userEvent.selectOptions(other.getByLabelText("Partner"), "Ella Grant");
  await userEvent.type(other.getByLabelText("Games won"), second);
  await userEvent.click(sheet.getByRole("button", { name: "Add the game" }));
}

/** Added: the whole app refreshes, and the page says so. */
export const Added: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 201, body: { id: "00000000-0000-4000-8000-000000000901" } } }),
  play: async (context) => {
    await addGame(context, ["6", "4"]);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Got it! Your game's in, score and all\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=game.added`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/games", {
      params: { path: { socialId: FRIDAY_ID, date: "2026-11-20" } },
      body: { round: 3, court: 1, side1: [1, 4], side2: [2, 3], side1Games: 6, side2Games: 4, placesVersion: 1 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused: back to the week's page, refreshed with the draw as it is now, saying why. */
const addRefused = (games: [string, string], reply: Reply, notice: string, says: RegExp): Story => ({
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: reply }),
  play: async (context) => {
    await addGame(context, games);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=game.${notice}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
});

/** A 400 with a level score, on a court of the river: that's why. */
export const LevelGame = addRefused(
  ["5", "5"],
  { status: 400, body: { errors: { side1Games: ["A river game can't end level."] } } },
  "level",
  /^That game wasn't addedA river game can't end level: settle it on court, then put in the winning score\.$/,
);

/** Any other 400: the round, the court or a side doesn't fit. */
export const GameDoesntFit = addRefused(
  ["6", "4"],
  { status: 400, body: { errors: { side1: ["Two a side on a doubles court."] } } },
  "game",
  /^That game wasn't addedPick the round and court it was played on, and who played, two a side on a doubles court\.$/,
);

/** One of them has a score in that round already: the API's type has words of its own. */
export const GameScored = addRefused(
  ["6", "4"],
  { status: 409, body: { type: "game-scored" } },
  "game-scored",
  /^That game wasn't addedOne of these players' games in that round has a score already\. Change that one instead\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const GameChanged = addRefused(
  ["6", "4"],
  { status: 409, body: { type: "something-new" } },
  "changed",
  /^That game wasn't addedThings moved while you were looking at the draw\. Have a look and try again\.$/,
);

/**
 * A side's games left out (the browser asks for them first, so called as a form changed by hand would): nothing is
 * sent, and the page says what it takes.
 */
export const GamesLeftOut: Story = {
  parameters: noSnapshot,
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ socialId: FRIDAY_ID, date: "2026-11-20", round: "3", court: "1", side1Games: "6" })) {
      form.set(name, value);
    }
    await expect(addSocialGame(form)).rejects.toThrow();
    const landed = `${PAGE}?notice=game.games`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(socialGameNotices.read(queryOf(landed))?.words).toEqual({
      title: "That game wasn't added",
      description: "Put in each side's games, from 0 to 99.",
    });
  },
};
