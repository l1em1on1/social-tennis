import { socialScoreWords } from "@/words/social-scores";
import { courtName } from "@/words/courts";
import { useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { scoreSocialGame } from "@/lib/actions/social-scores";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { socialScoreNotices } from "@/words/social-score-notices";
import { SocialScoreNotice } from "./social-score-notices";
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

export const PutItIn: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 1, court: courtName(1) }),
      }),
    );
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: socialScoreWords.title({ round: 1, court: courtName(1) }),
    });
    await expect(sheet).toHaveTextContent(socialScoreWords.howMany);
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
    await userEvent.click(within(sheet).getByRole("button", { name: socialScoreWords.save }));
    await expect(sheet).not.toHaveAttribute("open");
  },
};

export const ChangeInTheRiver: Story = {
  args: {
    socialId: FRIDAY_ID,
    date: "2026-11-20",
    game: RIVER_SCORED_DRAW.rounds[0].games[0],
    river: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.change.full, round: 1, court: courtName(1) }),
      }),
    );
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: socialScoreWords.title({ round: 1, court: courtName(1) }),
    });
    await expect(sheet).toHaveTextContent(socialScoreWords.howManyRiver);
    await expect(within(sheet).getByRole("spinbutton", { name: "Alex Morgan and Sam Morgan" })).toHaveValue(6);
    await expect(within(sheet).getByRole("spinbutton", { name: "Nia Brooks and Ella Grant" })).toHaveValue(4);
  },
};

export const Short: Story = {
  args: { manage: true, short: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Score, round 1, Court 1" })).toBeVisible();
  },
};

export const LongNamesLineUp: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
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
    await userEvent.click(
      canvas.getByRole("button", {
        name: socialScoreWords.buttonLabel({ button: socialScoreWords.add.full, round: 1, court: courtName(1) }),
      }),
    );
    const sheet = within(
      within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialScoreWords.title({ round: 1, court: courtName(1) }) }),
    );
    const [long, short] = sheet.getAllByRole("spinbutton");
    await expect(long).toHaveAccessibleName("Bartholomew Featherstonehaugh-Cholmondeley and Wilhelmina Fotheringay-Phipps");
    await expect(long.getBoundingClientRect().top).toBe(short.getBoundingClientRect().top);
    const [jo, nia] = [sheet.getByText("Jo Bennett"), sheet.getByText("Nia Brooks")];
    await expect(nia.getBoundingClientRect().top).toBeGreaterThan(jo.getBoundingClientRect().top);
  },
};

const SCORE = "PUT /socials/{socialId}/sessions/{date}/games/{gameId}/score";
const PAGE = `/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26?game=${clubNightGame.id}`;
type Play = Parameters<NonNullable<Story["play"]>>[0];

const [firstRound, ...laterRounds] = CLUB_NIGHT_DRAW.rounds;
const SCORED_DRAW = {
  ...CLUB_NIGHT_DRAW,
  rounds: [{ ...firstRound, games: [{ ...clubNightGame, score: { side1: 6, side2: 4, version: 1 } }] }, ...laterRounds],
};

function Landed(): ReactNode {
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

async function score({ canvas, canvasElement, userEvent }: Play, games: [string, string]): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: /^(Put the score in|Change the score), round 1/ }));
  const sheet = within(
    within(canvasElement.ownerDocument.body).getByRole("dialog", { name: socialScoreWords.title({ round: 1, court: courtName(1) }) }),
  );
  for (const [index, box] of sheet.getAllByRole("spinbutton").entries()) {
    await userEvent.clear(box);
    await userEvent.type(box, games[index]);
  }
  await userEvent.click(sheet.getByRole("button", { name: socialScoreWords.save }));
}

export const Saved: Story = {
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

const scoreRefused = (args: Story["args"], games: [string, string], reply: Reply, landed: string, says: string): Story => ({
  args,
  render: landing,
  beforeEach: () => scriptApi({ [SCORE]: reply }),
  play: async (context) => {
    await score(context, games);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
});

export const LevelInTheRiver = scoreRefused(
  { ...ChangeInTheRiver.args, manage: true },
  ["5", "5"],
  { status: 400, body: { errors: { side1: ["A river game can't end level."] } } },
  `/manage/socials/${FRIDAY_ID}/weeks/2026-11-20?game=${RIVER_SCORED_DRAW.rounds[0].games[0].id}&notice=score.level`,
  refusalText(socialScoreNotices.words.refused.level),
);

export const ScoreChanged = scoreRefused(
  {},
  ["6", "4"],
  { status: 409, body: { type: "score-changed" } },
  `${PAGE}&notice=score.score-changed`,
  refusalText(socialScoreNotices.words.refused["score-changed"]),
);

export const GameGone = scoreRefused(
  {},
  ["6", "4"],
  { status: 404 },
  `${PAGE}&notice=score.changed`,
  refusalText(socialScoreNotices.words.refused.changed),
);

export const GamesLeftOut: Story = {
  play: async () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ socialId: CLUB_NIGHT_ID, date: "2026-11-26", gameId: clubNightGame.id, side1: "6" })) {
      form.set(name, value);
    }
    await expect(scoreSocialGame(form)).rejects.toThrow();
    const landed = `${PAGE}&notice=score.games`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(socialScoreNotices.read(queryOf(landed))?.words).toEqual(socialScoreNotices.words.refused.games);
  },
};

type Props = Parameters<typeof SocialScoreSheet>[0];

function Refreshable({ before, after }: { before: Props; after: Props["game"] }): ReactNode {
  const [refreshed, setRefreshed] = useState(false);
  return (
    <>
      <SocialScoreSheet {...before} game={refreshed ? after : before.game} />
      <button type="button" onClick={() => setRefreshed(true)}>
        Refresh
      </button>
    </>
  );
}

/** The page refreshes under an open sheet, where a score is typed but not saved. */
const refreshedTo = (after: Props["game"], boxes: [number, number]): Story => ({
  render: (args) => <Refreshable before={args} after={after} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const refresh = canvas.getByRole("button", { name: "Refresh" });
    await userEvent.click(canvas.getByRole("button", { name: /^Put the score in, round 1/ }));
    const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog"));
    const games = (): number[] => sheet.getAllByRole<HTMLInputElement>("spinbutton").map((box) => box.valueAsNumber);
    for (const [index, box] of sheet.getAllByRole("spinbutton").entries()) await userEvent.type(box, ["6", "4"][index]);
    await expect(games()).toEqual([6, 4]);

    refresh.click();
    await waitFor(() => expect(games()).toEqual(boxes));
  },
});

export const ScoredWhileOpen = refreshedTo({ ...clubNightGame, score: { side1: 4, side2: 6, version: 1 } }, [4, 6]);

export const AnotherGameWhileOpen = refreshedTo({ ...clubNightGame, id: "00000000-0000-4000-8000-000000000902" }, [NaN, NaN]);

export const PlayersSwappedWhileOpen = refreshedTo(
  { ...clubNightGame, side1: [clubNightGame.side2[0], clubNightGame.side1[1]], side2: [clubNightGame.side1[0], clubNightGame.side2[1]] },
  [NaN, NaN],
);
