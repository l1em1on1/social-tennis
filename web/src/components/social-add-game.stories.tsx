import { addGameWords } from "@/words/social-scores";
import { useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { addSocialGame } from "@/lib/actions/social-scores";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialAddGame } from "./social-add-game";
import { socialGameNotices } from "@/words/social-score-notices";
import { SocialScoreNotice } from "./social-score-notices";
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
  within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: addGameWords.title }));

export const AsAMember: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: addGameWords.triggerMember }));
    const sheet = sheetOf(canvasElement);
    await expect(sheet.getByLabelText("Round")).toHaveValue("3");
    await expect(sheet.getByLabelText(addGameWords.court)).toHaveValue("1");
    const one = within(sheet.getByRole("group", { name: addGameWords.one }));
    await expect(one.getByLabelText(addGameWords.first)).toHaveDisplayValue("Alex Morgan");
    await expect(one.getByLabelText(addGameWords.partner)).toBeVisible();
    await expect([...(one.getByLabelText(addGameWords.partner) as HTMLSelectElement).options].map((option) => option.textContent)).toEqual([
      addGameWords.pick,
      "Alex Morgan",
      "Ella Grant",
      "Nia Brooks",
      "Sam Morgan",
    ]);
    await expect(within(sheet.getByRole("group", { name: addGameWords.other })).getByLabelText(addGameWords.games)).toBeVisible();
    await expect(sheet.getByRole("button", { name: addGameWords.submit })).toBeVisible();
  },
};

export const AsAManager: Story = {
  args: { manage: true, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: addGameWords.title }));
    await expect(
      within(sheetOf(canvasElement).getByRole("group", { name: addGameWords.one })).getByLabelText(addGameWords.first),
    ).toHaveValue("");
  },
};

export const AKeptRound: Story = {
  args: { manage: true, draw: KEPT_ROUND_DRAW, yours: new Set() },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: addGameWords.title }));
    const sheet = sheetOf(canvasElement);
    const options = (): string[] =>
      [
        ...(within(sheet.getByRole("group", { name: addGameWords.one })).getByLabelText(addGameWords.first) as HTMLSelectElement).options,
      ].map((option) => option.textContent);
    await expect(sheet.getByLabelText("Round")).toHaveValue("2");
    await expect(options()).toContain("Ella Grant");
    await userEvent.selectOptions(sheet.getByLabelText("Round"), "Round 1");
    await expect(options()).toContain("Pat Visitor (guest)");
    await expect(options()).not.toContain("Ella Grant");
  },
};

export const OnASinglesCourt: Story = {
  args: { draw: { ...CLUB_NIGHT_COURTS_DRAW, roundCount: 4 }, courts: CLUB_NIGHT_COURTS, yours: new Set([PLAYERS.ella.id]) },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: addGameWords.triggerMember }));
    const sheet = sheetOf(canvasElement);
    await userEvent.selectOptions(sheet.getByLabelText(addGameWords.court), "Court 4 · singles");
    const one = within(sheet.getByRole("group", { name: addGameWords.one }));
    await expect(one.getByLabelText("Player")).toBeVisible();
    await expect(one.queryByLabelText(addGameWords.partner)).toBeNull();
  },
};

const ADD = "POST /socials/{socialId}/sessions/{date}/games";
const PAGE = `/socials/${FRIDAY_ID}/weeks/2026-11-20`;
type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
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

async function addGame({ canvas, canvasElement, userEvent }: Play, [first, second]: [string, string]): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: addGameWords.triggerMember }));
  const sheet = sheetOf(canvasElement);
  const one = within(sheet.getByRole("group", { name: addGameWords.one }));
  const other = within(sheet.getByRole("group", { name: addGameWords.other }));
  await userEvent.selectOptions(one.getByLabelText(addGameWords.partner), "Sam Morgan");
  await userEvent.type(one.getByLabelText(addGameWords.games), first);
  await userEvent.selectOptions(other.getByLabelText(addGameWords.first), "Nia Brooks");
  await userEvent.selectOptions(other.getByLabelText(addGameWords.partner), "Ella Grant");
  await userEvent.type(other.getByLabelText(addGameWords.games), second);
  await userEvent.click(sheet.getByRole("button", { name: addGameWords.submit }));
}

export const Added: Story = {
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

const addRefused = (games: [string, string], reply: Reply, notice: string, says: string): Story => ({
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: reply }),
  play: async (context) => {
    await addGame(context, games);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=game.${notice}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
});

export const LevelGame = addRefused(
  ["5", "5"],
  { status: 400, body: { errors: { side1Games: ["A river game can't end level."] } } },
  "level",
  refusalText(socialGameNotices.words.refused.level),
);

export const GameDoesntFit = addRefused(
  ["6", "4"],
  { status: 400, body: { errors: { side1: ["Two a side on a doubles court."] } } },
  "game",
  refusalText(socialGameNotices.words.refused.game),
);

export const GameScored = addRefused(
  ["6", "4"],
  { status: 409, body: { type: "game-scored" } },
  "game-scored",
  refusalText(socialGameNotices.words.refused["game-scored"]),
);

export const GameChanged = addRefused(
  ["6", "4"],
  { status: 409, body: { type: "something-new" } },
  "changed",
  refusalText(socialGameNotices.words.refused.changed),
);

export const GamesLeftOut: Story = {
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ socialId: FRIDAY_ID, date: "2026-11-20", round: "3", court: "1", side1Games: "6" })) {
      form.set(name, value);
    }
    await expect(addSocialGame(form)).rejects.toThrow();
    const landed = `${PAGE}?notice=game.games`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(socialGameNotices.read(queryOf(landed))?.words).toEqual(socialGameNotices.words.refused.games);
  },
};

const PlacesChange = (args: Parameters<typeof SocialAddGame>[0]): ReactNode => {
  const [refreshed, setRefreshed] = useState(false);
  const draw = refreshed ? { ...args.draw, placesVersion: args.draw.placesVersion + 1 } : args.draw;
  return (
    <>
      <SocialAddGame {...args} draw={draw} />
      <button type="button" onClick={() => setRefreshed(true)}>
        Refresh
      </button>
    </>
  );
};

/** The page refreshes under an open sheet once who holds the places has changed: the picks start again. */
export const RefreshedWhileOpen: Story = {
  render: (args) => <PlacesChange {...args} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const refresh = canvas.getByRole("button", { name: "Refresh" });
    await userEvent.click(canvas.getByRole("button", { name: addGameWords.triggerMember }));
    const sheet = sheetOf(canvasElement);
    const other = (): Body => within(sheet.getByRole("group", { name: addGameWords.other }));
    await userEvent.selectOptions(other().getByLabelText(addGameWords.first), "Nia Brooks");
    await userEvent.type(other().getByLabelText(addGameWords.games), "4");

    refresh.click();
    await waitFor(() => expect(other().getByLabelText(addGameWords.first)).toHaveValue(""));
    await expect(other().getByLabelText(addGameWords.games)).toHaveValue(null);
  },
};
