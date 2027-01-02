import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, fn, mocked, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { withNotice } from "@/lib/writes/core";
import { challengeRefusals, challengeWords } from "@/words/challenges";
import { ChallengeForm } from "./challenge-form";
import { ALEX, CANDIDATES, CHALLENGE_ID, CLUB_ID, JO, NIA, SAM } from "./challenge-story-data";

const words = challengeWords.form;
const MAKE = "/clubs/{clubId}/players/{playerId}/challenges";
const FAR = { playerId: "00000000-0000-4000-8000-0000000000e9", name: "Zoe Far", level: 2 };

const meta = {
  title: "Challenges/ChallengeForm",
  component: ChallengeForm,
  args: { clubId: CLUB_ID, playerId: ALEX.playerId, first: CANDIDATES, today: "2026-11-20", lastDay: "2026-12-20", canCount: false },
} satisfies Meta<typeof ChallengeForm>;
export default meta;
type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

async function pick({ canvas, userEvent }: Play, label: string, name: string): Promise<void> {
  await userEvent.type(canvas.getByRole("combobox", { name: label }), name);
  await userEvent.click(await canvas.findByRole("option", { name: new RegExp(name) }));
}

/** What the search route answers, by what's typed. */
function searching(found: (q: string) => Response): () => void {
  const real = window.fetch;
  window.fetch = fn(async (url) => found(new URL(String(url), location.href).searchParams.get("q") ?? ""));
  return () => {
    window.fetch = real;
  };
}
const members = (q: string): Response =>
  Response.json([...CANDIDATES, FAR].filter(({ name }) => name.toLowerCase().includes(q.toLowerCase())));

export const Singles: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => {
    const undo = [searching(members), scriptApi({ [`POST ${MAKE}`]: { status: 201, body: { id: CHALLENGE_ID } } })];
    return () => undo.forEach((each) => each());
  },
  play: async (context) => {
    const { canvas, userEvent } = context;
    await expect(canvas.queryByRole("radio", { name: challengeWords.kind.Counts })).toBeNull();
    // Not among those the page came with.
    await pick(context, words.opponent, FAR.name);
    await expect(canvas.getByRole("combobox", { name: words.opponent })).toHaveValue(FAR.name);
    await userEvent.type(canvas.getByLabelText(challengeWords.when.date), "2026-11-25");
    await userEvent.click(canvas.getByRole("radio", { name: words.games }));
    await userEvent.click(canvas.getByRole("radio", { name: challengeWords.kind.Private }));
    await userEvent.click(canvas.getByRole("button", { name: words.send }));
    await waitFor(() => expect(mocked(redirect)).toHaveBeenCalledWith(withNotice(`/challenges/${CHALLENGE_ID}`, "challenge", "made")));
    await expect(mocked(apiCall)).toHaveBeenCalledWith("POST", MAKE, {
      params: { path: { clubId: CLUB_ID, playerId: ALEX.playerId } },
      body: {
        kind: "Private",
        partnerId: null,
        opponentIds: [FAR.playerId],
        date: "2026-11-25",
        startTime: null,
        court: null,
        scoreFormat: null,
      },
    });
  },
};

/** Refused, it keeps everything picked. */
export const DoublesRefused: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => {
    const undo = [searching(members), scriptApi({ [`POST ${MAKE}`]: { status: 409, body: { type: "not-a-club-member" } } })];
    return () => undo.forEach((each) => each());
  },
  play: async (context) => {
    const { canvas, userEvent } = context;
    await userEvent.click(canvas.getByRole("radio", { name: words.doubles }));
    await pick(context, words.partner, SAM.name);
    await pick(context, words.firstOpponent, JO.name);
    await pick(context, words.secondOpponent, NIA.name);
    await userEvent.type(canvas.getByLabelText(challengeWords.when.date), "2026-11-25");
    await userEvent.type(canvas.getByLabelText(challengeWords.when.start), "18:30");
    await userEvent.click(canvas.getByRole("button", { name: words.send }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(challengeRefusals["not-a-club-member"]);
    await expect(mocked(apiCall)).toHaveBeenCalledWith(
      "POST",
      MAKE,
      expect.objectContaining({
        body: expect.objectContaining({
          partnerId: SAM.playerId,
          opponentIds: [JO.playerId, NIA.playerId],
          startTime: "18:30",
          scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
        }),
      }),
    );
    await expect(canvas.getByRole("radio", { name: words.doubles })).toBeChecked();
    await expect(canvas.getByRole("combobox", { name: words.partner })).toHaveValue(SAM.name);
    await expect(canvas.getByLabelText(challengeWords.when.date)).toHaveValue("2026-11-25");
  },
};

/** The switch went off after the form opened. */
export const CountsNoLonger: Story = {
  args: { canCount: true },
  beforeEach: () => {
    const undo = [searching(members), scriptApi({ [`POST ${MAKE}`]: { status: 409, body: { type: "challenges-dont-count" } } })];
    return () => undo.forEach((each) => each());
  },
  play: async (context) => {
    const { canvas, userEvent } = context;
    await expect(canvas.getByRole("radio", { name: challengeWords.kind.Friendly })).toBeChecked();
    await userEvent.click(canvas.getByRole("radio", { name: challengeWords.kind.Counts }));
    await expect(canvas.getByText(words.kindHint.Counts)).toBeVisible();
    await pick(context, words.opponent, JO.name);
    await userEvent.type(canvas.getByLabelText(challengeWords.when.date), "2026-11-25");
    await userEvent.click(canvas.getByRole("button", { name: words.send }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(challengeRefusals["challenges-dont-count"]);
    await expect(mocked(apiCall)).toHaveBeenCalledWith(
      "POST",
      MAKE,
      expect.objectContaining({ body: expect.objectContaining({ kind: "Counts" }) }),
    );
  },
};

export const NobodyPicked: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(challengeWords.when.date), "2026-11-25");
    await userEvent.click(canvas.getByRole("button", { name: words.send }));
    await expect(await canvas.findByText(words.pick)).toBeVisible();
    await expect(mocked(apiCall)).not.toHaveBeenCalled();
  },
};

/** The box holds the name alone, so changing it looks for the name. */
export const PickChanged: Story = {
  beforeEach: () => searching(members),
  play: async (context) => {
    const { canvas, userEvent } = context;
    await pick(context, words.opponent, JO.name);
    const box = canvas.getByRole("combobox", { name: words.opponent });
    await expect(box).toHaveValue(JO.name);
    await userEvent.type(box, "{Backspace}");
    await waitFor(() => expect(mocked(window.fetch)).toHaveBeenLastCalledWith(expect.stringContaining("q=Jo+Bennet"), expect.anything()));
    await expect(await canvas.findByRole("option")).toHaveTextContent(`${JO.name} · ${words.level(4)}`);
  },
};

/** A whole name typed counts as picked once the search finds the only one who has it. */
export const NameTyped: Story = {
  beforeEach: () => searching(members),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByRole("combobox", { name: words.opponent }), FAR.name);
    await canvas.findByRole("option");
    await expect(new FormData(canvasElement.querySelector("form")!).get("opponentId")).toBe(FAR.playerId);
    await expect(canvas.getByRole("combobox", { name: words.opponent })).toBeValid();
  },
};

export const SearchFails: Story = {
  beforeEach: () => searching(() => new Response(null, { status: 502 })),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // Among those the page came with, but there may be another of the same name.
    await userEvent.type(canvas.getByRole("combobox", { name: words.opponent }), JO.name);
    await expect(await canvas.findByText(words.lookFailed)).toBeVisible();
    await expect(new FormData(canvasElement.querySelector("form")!).get("opponentId")).toBe("");
  },
};
