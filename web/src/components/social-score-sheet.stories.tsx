import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { scoreSocialGame } from "@/lib/actions";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialScoreNotice, socialScoreNotices } from "./social-score-notices";
import { SocialScoreSheet } from "./social-score-sheet";
import { CLUB_NIGHT_DRAW, CLUB_NIGHT_ID, FRIDAY_ID, RIVER_SCORED_DRAW } from "./social-story-data";

const [clubNightGame] = CLUB_NIGHT_DRAW.rounds[0].games;

const meta = {
  title: "Socials/SocialScoreSheet",
  component: SocialScoreSheet,
  // Club Night's round 1, a full redraw: Pat, a guest, and Alex against Jo and Nia, no score yet.
  args: {
    socialId: CLUB_NIGHT_ID,
    date: "2026-11-26",
    manage: false,
    round: 1,
    court: "Court 1",
    game: clubNightGame,
    river: false,
  },
} satisfies Meta<typeof SocialScoreSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Putting a score in (#16, PR 7): the button says which game, and opens a sheet with a box for each side's games,
 * labelled by its names, a guest's too. Outside the river a level score is fine, so the sheet says nothing of it.
 */
export const PutItIn: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Put the score in, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" });
    await expect(sheet).toHaveTextContent("How many games did each side win?");
    await expect(sheet).not.toHaveTextContent("level");
    const [pats, jos] = [
      within(sheet).getByRole("spinbutton", { name: "Pat Visitor and Alex Morgan" }),
      within(sheet).getByRole("spinbutton", { name: "Jo Bennett and Nia Brooks" }),
    ];
    await expect(pats).toBeVisible();
    await userEvent.type(pats, "6");
    await userEvent.type(jos, "4");
    await expect(jos).toHaveValue(4);
    // Saving closes the sheet, as any sheet's form does, and the page comes back with the score.
    await userEvent.click(within(sheet).getByRole("button", { name: "Save the score" }));
    await expect(sheet).not.toHaveAttribute("open");
  },
};

/** In the river: a game can't end level, and the sheet says to settle it on court first. Changing starts from the score. */
export const ChangeInTheRiver: Story = {
  args: {
    socialId: FRIDAY_ID,
    date: "2026-11-20",
    game: RIVER_SCORED_DRAW.rounds[0].games[0],
    river: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change the score, round 1, Court 1" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" });
    await expect(sheet).toHaveTextContent("A river game can't end level: settle it on court first.");
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Sam Morgan" })).toHaveValue(6);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Ella Grant" })).toHaveValue(4);
  },
};

/** On a court's narrow card, for its managers: a word on the button, and the same sheet. */
export const Short: Story = {
  args: { manage: true, short: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Score, round 1, Court 1" })).toBeVisible();
  },
};

/**
 * A partner to a line, and the boxes in line (the owner's review of #349): a long name takes more lines on its side,
 * and both boxes still start at the same height, under their labels.
 */
export const LongNamesLineUp: Story = {
  args: {
    game: {
      ...clubNightGame,
      side1: [
        { ...clubNightGame.side1[0], name: "Bartholomew Featherstonehaugh-Cholmondeley" },
        { ...clubNightGame.side1[1], name: "Wilhelmina Fotheringay-Phipps" },
      ],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Put the score in, round 1, Court 1" }));
    const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" }));
    const [long, short] = sheet.getAllByRole("spinbutton");
    await expect(long).toHaveAccessibleName("Bartholomew Featherstonehaugh-Cholmondeley and Wilhelmina Fotheringay-Phipps");
    await expect(long.getBoundingClientRect().top).toBe(short.getBoundingClientRect().top);
    const [jo, nia] = [sheet.getByText("Jo Bennett"), sheet.getByText("Nia Brooks")];
    await expect(nia.getBoundingClientRect().top).toBeGreaterThan(jo.getBoundingClientRect().top);
  },
};

/*
 * The real `scoreSocialGame` (#288, ADR-0042), with the API's reply scripted. It lands on the week's page it came from,
 * its members' or its managers', which are snapshotted from e2e, so these render what those pages say above their cards,
 * and take no snapshot.
 */
const SCORE = "PUT /socials/{socialId}/sessions/{date}/games/{gameId}/score";
const PAGE = `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26?game=${clubNightGame.id}`;
const noSnapshot = { chromatic: { disableSnapshot: true } };

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Club Night's draw with round 1's score in, as the page reads it once it's saved. */
const [firstRound, ...laterRounds] = CLUB_NIGHT_DRAW.rounds;
const SCORED_DRAW = {
  ...CLUB_NIGHT_DRAW,
  rounds: [{ ...firstRound, games: [{ ...clubNightGame, score: { side1: 6, side2: 4, version: 1 } }] }, ...laterRounds],
};

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <SocialScoreNotice query={queryOf(landed)} draw={SCORED_DRAW} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialScoreSheet {...args} />
  </div>
);

/** Puts a score in, or changes it, from the sheet. */
async function score({ canvas, canvasElement, userEvent }: Play, games: [string, string]) {
  await userEvent.click(canvas.getByRole("button", { name: /^(Put the score in|Change the score), round 1/ }));
  const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Round 1 · Court 1" }));
  for (const [index, box] of sheet.getAllByRole("spinbutton").entries()) {
    await userEvent.clear(box);
    await userEvent.type(box, games[index]);
  }
  await userEvent.click(sheet.getByRole("button", { name: "Save the score" }));
}

/** Saved: the whole app refreshes, and the members' page says it, from the draw as it is now. */
export const Saved: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [SCORE]: { status: 204 } }),
  play: async (context) => {
    await score(context, ["6", "4"]);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Got it! Round 1's score is in: Pat Visitor & Alex Morgan 6–4 Jo Bennett & Nia Brooks\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}&notice=score.saved`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/games/{gameId}/score", {
      params: { path: { socialId: CLUB_NIGHT_ID, date: "2026-11-26", gameId: clubNightGame.id } },
      body: { side1: 6, side2: 4, version: null },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused: back to the week's page it came from, refreshed with the draw as it is now, saying why. */
const scoreRefused = (args: Story["args"], games: [string, string], reply: Reply, landed: string, says: RegExp): Story => ({
  args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [SCORE]: reply }),
  play: async (context) => {
    await score(context, games);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
});

/** A level score in the river (a 400), from its managers' page. */
export const LevelInTheRiver = scoreRefused(
  { ...ChangeInTheRiver.args, manage: true },
  ["5", "5"],
  { status: 400, body: { errors: { side1: ["A river game can't end level."] } } },
  `/manage/socials/${FRIDAY_ID}/weeks/2026-11-20?game=${RIVER_SCORED_DRAW.rounds[0].games[0].id}&notice=score.level`,
  /^That score didn't saveA river game can't end level: settle it on court, then put in the winning score\.$/,
);

/** Someone else put a score in meanwhile: the API's type has words of its own. */
export const ScoreChanged = scoreRefused(
  {},
  ["6", "4"],
  { status: 409, body: { type: "score-changed" } },
  `${PAGE}&notice=score.score-changed`,
  /^That score didn't saveSomeone put a score in for this game while you were looking\. Have a look at it, and change it if it's wrong\.$/,
);

/** A game the draw no longer has (a 404, with no type): things moved. */
export const GameGone = scoreRefused(
  {},
  ["6", "4"],
  { status: 404 },
  `${PAGE}&notice=score.changed`,
  /^That score didn't saveThings moved while you were looking at the draw\. Have a look and try again\.$/,
);

/**
 * A side's games left out (the browser asks for them first, so called as a form changed by hand would): nothing is
 * sent, and the page says what it takes.
 */
export const GamesLeftOut: Story = {
  parameters: noSnapshot,
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ socialId: CLUB_NIGHT_ID, date: "2026-11-26", gameId: clubNightGame.id, side1: "6" })) {
      form.set(name, value);
    }
    await expect(scoreSocialGame(form)).rejects.toThrow();
    const landed = `${PAGE}&notice=score.games`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(socialScoreNotices.read(queryOf(landed))?.words).toEqual({
      title: "That score didn't save",
      description: "Put in each side's games, from 0 to 99.",
    });
  },
};
